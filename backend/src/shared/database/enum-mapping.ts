import type { Category } from '@triage/contracts';
import type { Category as DbCategory } from '../../generated/prisma/client.js';

/**
 * Contract category strings contain spaces and slashes, so the database enum uses
 * identifiers. The other enums have identical values in both places.
 */
const CATEGORY_TO_DB = {
  'Bug/Technical Issue': 'BugTechnicalIssue',
  Billing: 'Billing',
  'Feature Request': 'FeatureRequest',
  'General Inquiry': 'GeneralInquiry',
} as const satisfies Record<Category, DbCategory>;

const CATEGORY_FROM_DB = Object.fromEntries(
  Object.entries(CATEGORY_TO_DB).map(([contract, db]) => [db, contract]),
) as Record<DbCategory, Category>;

export function categoryToDb(category: Category): DbCategory {
  return CATEGORY_TO_DB[category];
}

export function categoryFromDb(category: DbCategory): Category {
  return CATEGORY_FROM_DB[category];
}
