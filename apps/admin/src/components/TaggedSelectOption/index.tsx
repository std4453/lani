import type { ReactNode } from 'react';
import styles from './index.module.less';

export default function TaggedSelectOption({
  children,
  tag,
}: {
  children: ReactNode;
  tag: ReactNode;
}) {
  return (
    <span className={styles.option}>
      <span>{children}</span>
      <span>{tag}</span>
    </span>
  );
}
