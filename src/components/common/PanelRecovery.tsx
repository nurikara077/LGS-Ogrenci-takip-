import React from 'react';

class PanelImportError extends Error {
  constructor(cause: unknown, readonly reset: () => void) {
    super('Panel dosyası yüklenemedi', {cause});
  }
}

// Keep successful lazy types shared. Only the failed import is replaceable.
export function lazyPanel<T extends React.ComponentType<any>>(load: () => Promise<{default: T}>) {
  const createView = () => React.lazy(() => load().catch(cause => {
    throw new PanelImportError(cause, () => { View = createView(); });
  }));
  let View = createView();
  return function DeferredPanel(props: React.ComponentProps<T>) {
    return React.createElement(View, props);
  };
}

type Props = {children: React.ReactNode; onHome: () => void};

export class PanelRecovery extends React.Component<Props> {
  declare readonly props: Props;
  declare setState: (state: {failed: boolean}) => void;
  state = {failed: false};

  componentDidCatch(error: unknown) {
    // Reset only after React commits the fallback. Doing this in the import
    // rejection would start another request on each Suspense render.
    if (error instanceof PanelImportError) error.reset();
  }

  static getDerivedStateFromError() {
    return {failed: true};
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const retry = () => this.setState({failed: false});
    return (
      <section role="alert" className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-5 text-center">
        <h2 className="text-lg font-bold text-slate-900">Bu ekran açılamadı</h2>
        <p className="mt-2 text-sm text-slate-600">Bağlantınızı kontrol edip tekrar deneyin. Sorun sürerse sayfayı yenileyin.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={retry} className="rounded-xl bg-blue-800 px-4 py-3 font-semibold text-white">Tekrar dene</button>
          <button type="button" onClick={() => {this.props.onHome(); retry();}} className="rounded-xl border px-4 py-3 font-semibold text-blue-900">Ana menüye dön</button>
        </div>
        <button type="button" onClick={() => window.location.reload()} className="mt-2 p-3 text-sm underline">Sayfayı yenile</button>
      </section>
    );
  }
}
