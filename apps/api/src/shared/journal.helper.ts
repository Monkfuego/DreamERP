export interface JournalLineInput {
  accountCode: string;
  accountName: string;
  debitPaise: bigint;
  creditPaise: bigint;
}

/**
 * Enforces the double-entry accounting invariant:
 * total debits must equal total credits, and every line must be non-negative.
 */
export function assertBalancedJournal(lines: JournalLineInput[]): void {
  if (lines.length < 2) {
    throw new Error('Journal entry must have at least two lines.');
  }
  let totalDebit = 0n;
  let totalCredit = 0n;
  for (const line of lines) {
    if (line.debitPaise < 0n || line.creditPaise < 0n) {
      throw new Error('Journal line amounts cannot be negative.');
    }
    totalDebit += line.debitPaise;
    totalCredit += line.creditPaise;
  }
  if (totalDebit === 0n || totalDebit !== totalCredit) {
    throw new Error(
      `Unbalanced journal entry: debits=${totalDebit.toString()} credits=${totalCredit.toString()}`,
    );
  }
}
