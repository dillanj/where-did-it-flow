import type { FastifyPluginAsync } from 'fastify'
import { createAccountsRoutes } from './accounts/adapter/http/accounts-routes'
import { createAccountsRepository } from './accounts/adapter/sqlite/accounts-repository'
import { AccountsService } from './accounts/service/accounts-service'
import { createCategoryRulesRoutes } from './category-rules/adapter/http/category-rules-routes'
import { createCategoryRulesRepository } from './category-rules/adapter/sqlite/category-rules-repository'
import { CategoryRulesService } from './category-rules/service/category-rules-service'
import { createCsvFileStorageAdapter } from './csv-import/adapter/files/csv-file-storage-adapter'
import { createCsvImportRoutes } from './csv-import/adapter/http/csv-import-routes'
import { createCsvParserAdapter } from './csv-import/adapter/parsing/csv-parser-adapter'
import { createCsvImportRepository } from './csv-import/adapter/sqlite/csv-import-repository'
import { CsvImportService } from './csv-import/service/csv-import-service'
import { createDashboardRoutes } from './dashboard/adapter/http/dashboard-routes'
import { createDashboardRepository } from './dashboard/adapter/sqlite/dashboard-repository'
import { createDashboardService } from './dashboard/service/dashboard-service'
import type { DatabaseClient } from '../db/connection'
import { createBootstrapRoutes } from './app-bootstrap/adapter/http/bootstrap-routes'
import { createAppBootstrapRepository } from './app-bootstrap/adapter/sqlite/app-bootstrap-repository'
import { createAppBootstrapService } from './app-bootstrap/service/app-bootstrap-service'

export type CreateRegisterAppRoutesInput = {
  databaseClient: DatabaseClient
  workspaceRoot?: string
}

export const createRegisterAppRoutes = (
  input: CreateRegisterAppRoutesInput
): FastifyPluginAsync => {
  const registerAppRoutes: FastifyPluginAsync = async (fastify) => {
    const bootstrapService = createAppBootstrapService({
      clock: {
        nowIso: () => new Date().toISOString()
      },
      repository: createAppBootstrapRepository(input.databaseClient)
    })

    await fastify.register(
      createBootstrapRoutes({
        service: bootstrapService
      })
    )

    const accountsService = new AccountsService({
      repository: createAccountsRepository(input.databaseClient)
    })

    await fastify.register(
      createAccountsRoutes({
        service: accountsService
      })
    )

    const categoryRulesRepository = createCategoryRulesRepository(input.databaseClient)
    const categoryRulesService = new CategoryRulesService({
      repository: categoryRulesRepository
    })

    await fastify.register(
      createCategoryRulesRoutes({
        service: categoryRulesService
      })
    )

    const dashboardRepository = createDashboardRepository(input.databaseClient)
    await fastify.register(createDashboardRoutes(createDashboardService(dashboardRepository)))

    const csvImportService = new CsvImportService({
      repository: createCsvImportRepository(input.databaseClient),
      fileStorage: createCsvFileStorageAdapter(input.workspaceRoot),
      csvParser: createCsvParserAdapter(),
      categoryRulesRepository
    })

    await fastify.register(
      createCsvImportRoutes({
        csvImportService
      })
    )
  }

  return registerAppRoutes
}
