import type { SyncMutation, SyncBatchResponse } from '@dream-erp/api-contracts';

export interface OutboxStorage {
  enqueue(mutation: SyncMutation): Promise<void>;
  listPending(): Promise<SyncMutation[]>;
  markSynced(ids: string[]): Promise<void>;
}

/**
 * Offline-first outbox manager shared by Web PWA (IndexedDB) and Tauri Desktop (SQLite).
 * Financial postings are never auto-merged; conflicts route to human review.
 */
export class SyncEngine {
  constructor(
    private readonly storage: OutboxStorage,
    private readonly pushFn: (batch: SyncMutation[]) => Promise<SyncBatchResponse>,
  ) {}

  async queueMutation(mutation: SyncMutation): Promise<void> {
    await this.storage.enqueue(mutation);
  }

  async flush(): Promise<SyncBatchResponse> {
    const pending = await this.storage.listPending();
    if (pending.length === 0) {
      return { acceptedIds: [], conflicts: [] };
    }
    const result = await this.pushFn(pending);
    if (result.acceptedIds.length > 0) {
      await this.storage.markSynced(result.acceptedIds);
    }
    return result;
  }
}
