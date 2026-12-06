import { useSignalValue } from '@tcn/state'
import { CategoryRulesPanel } from '../category-rules/view/components/category-rules-panel'
import { CsvImportWrapper } from '../csv-import/view/wrapper'
import { DashboardWrapper } from '../dashboard/view/wrapper'
import type { AppPresenter } from '../presenter/app-presenter'

export type AppWorkspaceProps = {
  presenter: AppPresenter
}

export const AppWorkspace = ({ presenter }: AppWorkspaceProps) => {
  const broadcasts = presenter.broadcasts
  const workspace = useSignalValue(broadcasts.workspace)
  const hasInitializedImport = useSignalValue(broadcasts.hasInitializedImport)
  const importInitializationFailed = useSignalValue(broadcasts.importInitializationFailed)

  return (
    <main className='import-page'>
      <nav className='actions compact workspace-nav' aria-label='Workspace'>
        <button
          type='button'
          className={workspace === 'dashboard' ? 'accent' : undefined}
          aria-pressed={workspace === 'dashboard'}
          onClick={() => presenter.selectWorkspace('dashboard')}
        >
          Dashboard
        </button>
        <button
          type='button'
          className={workspace === 'import' ? 'accent' : undefined}
          aria-pressed={workspace === 'import'}
          onClick={() => presenter.selectWorkspace('import')}
        >
          Import
        </button>
      </nav>
      <div hidden={workspace !== 'dashboard'}>
        <DashboardWrapper presenter={presenter.dashboardPresenter} accountsPresenter={presenter.accountsPresenter} />
      </div>
      <div hidden={workspace !== 'import'}>
        {hasInitializedImport ? (
          <>
            <CsvImportWrapper presenter={presenter.csvImportPresenter} />
            <CategoryRulesPanel presenter={presenter.categoryRulesPresenter} />
          </>
        ) : (
          <section className='panel'>
            <header className='panel-header'><h2>CSV import</h2></header>
            {importInitializationFailed ? (
              <>
                <p className='status error' role='alert'>Could not load the import workspace.</p>
                <div className='actions'>
                  <button type='button' className='accent' onClick={presenter.retryImportInitialization}>Retry import setup</button>
                </div>
              </>
            ) : <p className='status' role='status'>Loading import workspace…</p>}
          </section>
        )}
      </div>
    </main>
  )
}
