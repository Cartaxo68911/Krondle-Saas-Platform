"use client";

type FinanceDrawerProps = {
  open: boolean;
  onClose: () => void;
};

export function FinanceDrawer({ open, onClose }: FinanceDrawerProps) {
  return (
    <>
      <div
        className={`krFinanceOverlay ${open ? "is-open" : ""}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className={`krFinanceDrawer ${open ? "is-open" : ""}`} aria-hidden={!open}>
        <div className="krFinanceDrawer__header">
          <div>
            <h2 className="krFinanceDrawer__title">Área Financeira</h2>
            <p className="krFinanceDrawer__subtitle">Secção 1 · Resumo do Negócio</p>
          </div>

          <button className="krFinanceDrawer__close" onClick={onClose} aria-label="Fechar área financeira">
            ✕
          </button>
        </div>

        <div className="krFinanceDrawer__content">
          <div className="krFinanceDrawer__card">
            <h3>Resumo do Negócio</h3>
            <p>
              Aqui vai entrar a visão principal do negócio: faturação, despesas,
              lucro, ticket médio e indicadores principais.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}