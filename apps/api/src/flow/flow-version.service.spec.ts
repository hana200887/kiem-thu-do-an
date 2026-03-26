import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { FlowVersionService } from './flow-version.service';
import { checkDB } from '../test-utils/check-db.util';

/**
 * Minimal Prisma mock shape focused on the methods FlowVersionService calls.
 * Keeping this narrow makes each unit test explicit and easy to audit.
 */
function buildPrismaMock() {
  return {
    flow: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    flowVersion: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
  };
}

describe('FlowVersionService', () => {
  let serviceUnderTest: FlowVersionService;
  let prismaMock: ReturnType<typeof buildPrismaMock>;

  beforeEach(() => {
    prismaMock = buildPrismaMock();
    serviceUnderTest = new FlowVersionService(prismaMock as any);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('creates a new version and increments the version number', async () => {
    // Test Case ID: TC-2.3.1.4-001
    // Section mapping: 2.3.1.4 - "Quan ly phien ban"
    // Objective: verify owner can save a new version with monotonically increasing version number.
    prismaMock.flow.findUnique.mockResolvedValue({ id: 'flow-01', userId: 'owner-01' });
    prismaMock.flowVersion.findFirst.mockResolvedValue({ versionNumber: 2 });
    prismaMock.flowVersion.create.mockResolvedValue({ id: 'version-03', versionNumber: 3 });

    const nodesSnapshot = [{ id: 'node-01' }];
    const edgesSnapshot = [{ id: 'edge-01' }];
    const version = await serviceUnderTest.createVersion(
      'flow-01',
      'owner-01',
      nodesSnapshot,
      edgesSnapshot,
      'Manual save',
      false,
    );

    expect(version).toEqual({ id: 'version-03', versionNumber: 3 });
    await checkDB(
      () => prismaMock.flowVersion.create.mock.calls[0][0].data,
      {
        flowId: 'flow-01',
        versionNumber: 3,
        nodes: nodesSnapshot,
        edges: edgesSnapshot,
        createdBy: 'owner-01',
        description: 'Manual save',
        isAutoSave: false,
      },
    );
  });

  it('denies version creation when user is not the owner (rollback guard)', async () => {
    // Test Case ID: TC-2.3.1.4-002
    // Section mapping: 2.3.1.4 - "Quan ly phien ban"
    // Objective: ensure ownership validation blocks writes before touching version tables.
    prismaMock.flow.findUnique.mockResolvedValue({ id: 'flow-locked', userId: 'owner-locked' });

    await expect(
      serviceUnderTest.createVersion('flow-locked', 'intruder-01', [], []),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Rollback/Integrity guard: no query should reach version tables after denial.
    expect(prismaMock.flowVersion.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.flowVersion.create).not.toHaveBeenCalled();
  });

  it('returns non-auto-save versions for an authorized user', async () => {
    // Test Case ID: TC-2.3.1.4-003
    // Section mapping: 2.3.1.4 - "Quan ly phien ban"
    // Objective: verify version history endpoint excludes auto-saves by query contract.
    const versionRows = [{ id: 'v2', isAutoSave: false }];
    prismaMock.flow.findUnique.mockResolvedValue({ id: 'flow-02', userId: 'owner-02' });
    prismaMock.flowVersion.findMany.mockResolvedValue(versionRows);

    const versions = await serviceUnderTest.getVersions('flow-02', 'owner-02');

    expect(versions).toEqual(versionRows);
    await checkDB(
      () => prismaMock.flowVersion.findMany.mock.calls[0][0],
      {
        where: { flowId: 'flow-02', isAutoSave: false },
        orderBy: { createdAt: 'desc' },
        include: {
          creator: {
            select: {
              id: true,
              name: true,
              email: true,
              avatar: true,
            },
          },
        },
      },
    );
  });

  it('reverts flow data to a previous version and records a new revert version', async () => {
    // Test Case ID: TC-2.3.1.4-004
    // Section mapping: 2.3.1.4 - "Quan ly phien ban"
    // Objective: verify revert restores snapshot data and creates a traceable follow-up version.
    const oldVersion = {
      id: 'version-old',
      flowId: 'flow-03',
      versionNumber: 4,
      nodes: [{ id: 'node-old' }],
      edges: [{ id: 'edge-old' }],
      flow: { userId: 'owner-03' },
    };
    const updatedFlow = { id: 'flow-03', nodes: oldVersion.nodes, edges: oldVersion.edges };
    const createdRevertVersion = { id: 'version-new', versionNumber: 5 };

    prismaMock.flowVersion.findUnique.mockResolvedValue(oldVersion);
    prismaMock.flow.update.mockResolvedValue(updatedFlow);
    prismaMock.flow.findUnique.mockResolvedValue({ id: 'flow-03', userId: 'owner-03' });
    prismaMock.flowVersion.findFirst.mockResolvedValue({ versionNumber: 4 });
    prismaMock.flowVersion.create.mockResolvedValue(createdRevertVersion);

    const result = await serviceUnderTest.revertToVersion('flow-03', 'version-old', 'owner-03');

    expect(result.flow).toEqual(updatedFlow);
    expect(result.version).toEqual(createdRevertVersion);
    expect(result.revertedFrom).toEqual(oldVersion);
    await checkDB(
      () => prismaMock.flow.update.mock.calls[0][0].data,
      {
        nodes: [{ id: 'node-old' }],
        edges: [{ id: 'edge-old' }],
        updatedAt: expect.any(Date),
      },
    );
  });

  it('rejects revert when version does not belong to requested flow (rollback guard)', async () => {
    // Test Case ID: TC-2.3.1.4-005
    // Section mapping: 2.3.1.4 - "Quan ly phien ban"
    // Objective: rollback check that prevents cross-flow corruption.
    prismaMock.flowVersion.findUnique.mockResolvedValue({
      id: 'version-x',
      flowId: 'flow-other',
      flow: { userId: 'owner-04' },
      nodes: [],
      edges: [],
      versionNumber: 1,
    });

    await expect(
      serviceUnderTest.revertToVersion('flow-04', 'version-x', 'owner-04'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Rollback/Integrity guard: no persistence call is allowed after flow-version mismatch.
    expect(prismaMock.flow.update).not.toHaveBeenCalled();
    expect(prismaMock.flowVersion.create).not.toHaveBeenCalled();
  });

  it('compares two versions and reports added/removed/modified entities', async () => {
    // Test Case ID: TC-2.3.1.4-006
    // Section mapping: 2.3.1.4 - "Quan ly phien ban"
    // Objective: verify diff logic used to inspect historical changes.
    prismaMock.flowVersion.findUnique
      .mockResolvedValueOnce({
        id: 'v1',
        flowId: 'flow-05',
        nodes: [{ id: 'node-a', label: 'old' }],
        edges: [{ id: 'edge-a', weight: 1 }],
        flow: { userId: 'owner-05' },
      })
      .mockResolvedValueOnce({
        id: 'v2',
        flowId: 'flow-05',
        nodes: [
          { id: 'node-a', label: 'new' },
          { id: 'node-b', label: 'added' },
        ],
        edges: [{ id: 'edge-b', weight: 2 }],
        flow: { userId: 'owner-05' },
      });

    const diff = await serviceUnderTest.compareVersions('v1', 'v2', 'owner-05');

    expect(diff.added.nodes).toEqual([{ id: 'node-b', label: 'added' }]);
    expect(diff.removed.nodes).toEqual([]);
    expect(diff.modified.nodes).toEqual([
      {
        id: 'node-a',
        before: { id: 'node-a', label: 'old' },
        after: { id: 'node-a', label: 'new' },
      },
    ]);
    expect(diff.added.edges).toEqual([{ id: 'edge-b', weight: 2 }]);
    expect(diff.removed.edges).toEqual([{ id: 'edge-a', weight: 1 }]);
  });

  it('fails compareWithCurrent when current flow cannot be found', async () => {
    // Test Case ID: TC-2.3.1.4-007
    // Section mapping: 2.3.1.4 - "Quan ly phien ban"
    // Objective: verify service throws a clear error instead of returning inconsistent diff output.
    prismaMock.flowVersion.findUnique.mockResolvedValue({
      id: 'v-current-ref',
      flowId: 'flow-missing',
      nodes: [],
      edges: [],
      flow: { userId: 'owner-06' },
    });
    prismaMock.flow.findUnique.mockResolvedValue(null);

    await expect(
      serviceUnderTest.compareWithCurrent('v-current-ref', 'owner-06'),
    ).rejects.toBeInstanceOf(NotFoundException);

    // Integrity guard: compare-only path must not mutate DB.
    expect(prismaMock.flow.update).not.toHaveBeenCalled();
    expect(prismaMock.flowVersion.create).not.toHaveBeenCalled();
  });
});

