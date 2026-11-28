import { describe, expect, it, vi } from 'vitest';
import { RealtimeEvent, rooms } from './realtime.events.js';
import type { RealtimeGateway } from './realtime.gateway.js';
import { RealtimeService } from './realtime.service.js';

describe('RealtimeService', () => {
  it('emits to the given room', () => {
    const emit = vi.fn();
    const to = vi.fn().mockReturnValue({ emit });
    const gateway = { server: { to } } as unknown as RealtimeGateway;

    new RealtimeService(gateway).emitToRoom(
      rooms.ward('h1', 'w1'),
      RealtimeEvent.BedStatusChanged,
      {
        bedId: 'b1',
        status: 'occupied',
      },
    );

    expect(to).toHaveBeenCalledWith('hospital:h1:ward:w1');
    expect(emit).toHaveBeenCalledWith('bed.status.changed', { bedId: 'b1', status: 'occupied' });
  });
});
