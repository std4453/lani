import { ensureXMLRoot, mergeXMLNode } from '@/utils/xml';
import { randomUUID } from 'crypto';
import fs from 'fs/promises';
import md5 from 'md5';
import pathModule from 'path';
import xml2js from 'xml2js';

export interface WriteFileIdempotentOptions {
  mkdir?: boolean;
}

export async function getFileHash(path: string) {
  try {
    await fs.stat(path);
    const currentContent = await fs.readFile(path);
    return md5(currentContent);
  } catch (error) {
    // 若文件不存在无视报错
    return '';
  }
}

export async function writeFileIdempotent(
  path: string,
  content: string | Buffer,
  { mkdir = true }: WriteFileIdempotentOptions = {},
) {
  if (mkdir) {
    await fs.mkdir(pathModule.dirname(path), { recursive: true });
  }

  const currentFileHash = await getFileHash(path);
  const newFileHash = await md5(content);
  if (currentFileHash !== newFileHash) {
    await fs.writeFile(path, content);
    return true;
  } else {
    return false;
  }
}

export interface WriteXMLFileIdempotentOptions {
  rootType: string;
  mkdir?: boolean;
  removeKeys?: string[];
}

const builder = new xml2js.Builder();
const parser = new xml2js.Parser();

export async function writeXMLFileIdempotent(
  path: string,
  content: any,
  { rootType, mkdir = true, removeKeys = [] }: WriteXMLFileIdempotentOptions,
) {
  if (mkdir) {
    await fs.mkdir(pathModule.dirname(path), { recursive: true });
  }

  let xmlObj: any = {};
  let currentContent = '';
  try {
    await fs.stat(path);
    currentContent = await fs.readFile(path, 'utf8');
    xmlObj = await parser.parseStringPromise(currentContent);
  } catch (error) {
    // 若文件不存在，xml格式有问题，无视报错，因为之后会覆盖它
    // 如果是没有读权限，或是目录，之后写入时肯定会报错，现在也可以无视
  }
  ensureXMLRoot(xmlObj, rootType);
  for (const key of removeKeys) {
    delete xmlObj[rootType][key];
  }
  mergeXMLNode(content, xmlObj[rootType]);
  const newContent = builder.buildObject(xmlObj);
  if (currentContent !== newContent) {
    const temporary = pathModule.join(
      pathModule.dirname(path),
      '.lani-' + randomUUID() + '.tmp',
    );
    try {
      await fs.writeFile(temporary, newContent, {
        encoding: 'utf-8',
        flag: 'wx',
      });
      await fs.rename(temporary, path);
    } catch (error) {
      await fs.rm(temporary, { force: true }).catch(() => undefined);
      throw error;
    }
    return true;
  } else {
    return false;
  }
}

export async function removeDirectoryIdempotent(path: string) {
  try {
    await fs.stat(path);
    await fs.rm(path, { recursive: true });
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}
