import type { Page } from '@playwright/test';

/** Opens the menu "More actions" of one row in a list and chooses from it. */
export async function chooseInRow(page: Page, row: string, action: string) {
  await page.getByRole('button', { name: `More actions: ${row}` }).click();
  await page
    .getByRole('button', { name: action, exact: true })
    .or(page.getByRole('link', { name: action, exact: true }))
    .click();
}
