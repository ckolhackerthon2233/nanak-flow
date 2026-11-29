import { describe, expect, it } from 'vitest';
import { countByStatus, waitingByDepartment } from './status';

const cardio = { id: 'd1', name: 'Cardiology' };
const ortho = { id: 'd2', name: 'Orthopaedics' };

describe('appointment status helpers', () => {
  it('counts every status, including absent ones', () => {
    const counts = countByStatus([{ status: 'SCHEDULED' }, { status: 'SCHEDULED' }, { status: 'COMPLETED' }]);
    expect(counts).toEqual({
      REQUESTED: 0,
      SCHEDULED: 2,
      CHECKED_IN: 0,
      COMPLETED: 1,
      CANCELLED: 0,
      NO_SHOW: 0,
    });
  });

  it('groups waiting patients by department, busiest first, ignoring cancellations', () => {
    const result = waitingByDepartment([
      { status: 'CHECKED_IN', department: ortho },
      { status: 'CHECKED_IN', department: ortho },
      { status: 'SCHEDULED', department: cardio },
      { status: 'CANCELLED', department: cardio },
      { status: 'CHECKED_IN', department: cardio },
    ]);
    expect(result).toEqual([
      { id: 'd2', name: 'Orthopaedics', waiting: 2, total: 2 },
      { id: 'd1', name: 'Cardiology', waiting: 1, total: 2 },
    ]);
  });
});
