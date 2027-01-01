import { Spinner } from '@fluentui/react-components';

/** Shown while a page's code is downloading. */
export function PageLoading({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div style={{ minHeight: fullScreen ? '100vh' : '50vh', display: 'grid', placeItems: 'center' }}>
      <Spinner label="Loading" />
    </div>
  );
}
