import { Injectable, Scope } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';

/**
 * Demonstrates NestJS TRANSIENT provider scope:
 * Every consumer injecting this service receives a brand-new, independent instance.
 */
@Injectable({ scope: Scope.TRANSIENT })
export class TransientTraceTokenProvider {
  readonly instanceId: string = `trn_${uuidv4().slice(0, 8)}`;
  readonly createdAt: string = new Date().toISOString();

  generateSubSpan(label: string): string {
    return `${this.instanceId}:${label}:${Date.now()}`;
  }
}
