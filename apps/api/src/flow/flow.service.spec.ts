import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { FlowService } from './flow.service';
import { FlowVersionService } from './flow-version.service';
import { FlowAuditService } from './flow-audit.service';
import { checkDB } from '../test-utils/check-db.util';

/**
 * Creates a minimal but explicit Prisma mock shape used by FlowService tests.
 * The test suite only defines methods that are touched by FlowService methods.
 */
function buildPrismaMock() {
  return {
    flow: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };
}

/**
 * Creates the mock contract for version-related side effects.
 */
function buildVersionServiceMock() {
  return {
    createVersion: jest.fn(),
    createVersionForCollaborator: jest.fn(),
  };
}

/**
 * Creates the mock contract for audit-log side effects.
 */
function buildAuditServiceMock() {
  return {
    logCreation: jest.fn(),
    logSave: jest.fn(),
    detectAndLogChanges: jest.fn(),
  };
}

describe('FlowService', () => {
  let serviceUnderTest: FlowService;
  let prismaMock: ReturnType<typeof buildPrismaMock>;
  let versionServiceMock: ReturnType<typeof buildVersionServiceMock>;
  let auditServiceMock: ReturnType<typeof buildAuditServiceMock>;

  beforeEach(() => {
    prismaMock = buildPrismaMock();
    versionServiceMock = buildVersionServiceMock();
    auditServiceMock = buildAuditServiceMock();

    serviceUnderTest = new FlowService(
      prismaMock as any,
      versionServiceMock as unknown as FlowVersionService,
      auditServiceMock as unknown as FlowAuditService,
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('returns all flows for a user sorted by newest update', async () => {
    // Test Case ID: TC-2.3.1.1-001
    // Section mapping: 2.3.1.1 - "Xem danh sach cac co so tri thuc"
    // Objective: verify the listing use case requests only the owner data with correct sort order.
    const expectedFlows = [{ id: 'flow-001' }, { id: 'flow-002' }];
    prismaMock.flow.findMany.mockResolvedValue(expectedFlows);

    const result = await serviceUnderTest.findAll('user-001');

    expect(result).toEqual(expectedFlows);
    await checkDB(
      () => prismaMock.flow.findMany.mock.calls[0][0],
      {
        where: { userId: 'user-001' },
        orderBy: { updatedAt: 'desc' },
      },
    );
  });

  it('creates a new flow and writes an audit entry', async () => {
    // Test Case ID: TC-2.3.1.5-001
    // Section mapping: 2.3.1.5 - "Tao co so tri thuc moi"
    // Objective: verify a new flow is persisted with default empty graph state and creation audit log.
    const createFlowPayload = { title: 'Architecture Notes', description: 'Initial draft' };
    const persistedFlow = { id: 'flow-new-001', ...createFlowPayload, userId: 'user-creator' };
    prismaMock.flow.create.mockResolvedValue(persistedFlow);
    auditServiceMock.logCreation.mockResolvedValue({ id: 'audit-001' });

    const createdFlow = await serviceUnderTest.create('user-creator', createFlowPayload as any);

    expect(createdFlow).toEqual(persistedFlow);
    expect(auditServiceMock.logCreation).toHaveBeenCalledWith('flow-new-001', 'user-creator');
    await checkDB(
      () => prismaMock.flow.create.mock.calls[0][0].data,
      {
        title: 'Architecture Notes',
        description: 'Initial draft',
        userId: 'user-creator',
        nodes: [],
        edges: [],
      },
    );
  });

  it('updates a flow with manual save and logs version + change audit', async () => {
    // Test Case ID: TC-2.3.2.3-001
    // Section mapping: 2.3.2.3 - "Chinh sua co so tri thuc"
    // Objective: verify manual save path records versioning/auditing before persisting latest flow data.
    const existingFlow = {
      id: 'flow-100',
      userId: 'owner-100',
      nodes: [{ id: 'node-old', position: { x: 0, y: 0 } }],
      edges: [],
    };
    const incomingNodes = [{ id: 'node-new', position: { x: 10, y: 10 } }];
    const incomingEdges = [{ id: 'edge-new', source: 'node-old', target: 'node-new' }];
    const updatePayload = {
      title: 'Updated Canvas',
      nodes: incomingNodes,
      edges: incomingEdges,
      isManualSave: true,
    };
    const persistedUpdate = { ...existingFlow, ...updatePayload };

    prismaMock.flow.findUnique.mockResolvedValue(existingFlow);
    versionServiceMock.createVersion.mockResolvedValue({ id: 'version-200' });
    auditServiceMock.logSave.mockResolvedValue({ id: 'audit-save-200' });
    auditServiceMock.detectAndLogChanges.mockResolvedValue(2);
    prismaMock.flow.update.mockResolvedValue(persistedUpdate);

    const result = await serviceUnderTest.update('owner-100', 'flow-100', updatePayload as any, true);

    expect(result).toEqual(persistedUpdate);
    expect(versionServiceMock.createVersion).toHaveBeenCalledWith(
      'flow-100',
      'owner-100',
      incomingNodes,
      incomingEdges,
      undefined,
      false,
    );
    expect(auditServiceMock.logSave).toHaveBeenCalledWith('flow-100', 'owner-100', 'version-200', {
      nodeCount: 1,
      edgeCount: 1,
    });
    expect(auditServiceMock.detectAndLogChanges).toHaveBeenCalledTimes(1);
    await checkDB(
      () => prismaMock.flow.update.mock.calls[0][0].data,
      {
        title: 'Updated Canvas',
        nodes: incomingNodes,
        edges: incomingEdges,
      },
    );
  });

  it('blocks update when the flow does not exist and performs rollback guard (no write)', async () => {
    // Test Case ID: TC-2.3.2.3-002
    // Section mapping: 2.3.2.3 - "Chinh sua co so tri thuc"
    // Objective: rollback check ensuring failed ownership/existence validation prevents all write operations.
    prismaMock.flow.findUnique.mockResolvedValue(null);

    await expect(
      serviceUnderTest.update('owner-404', 'flow-404', { title: 'Should not persist' } as any, true),
    ).rejects.toBeInstanceOf(NotFoundException);

    // Rollback/Integrity guard: once validation fails, no downstream write is allowed.
    expect(versionServiceMock.createVersion).not.toHaveBeenCalled();
    expect(auditServiceMock.logSave).not.toHaveBeenCalled();
    expect(prismaMock.flow.update).not.toHaveBeenCalled();
  });

  it('generates a share link with public flag and secure token', async () => {
    // Test Case ID: TC-2.3.1.7-001
    // Section mapping: 2.3.1.7 - "Chia se tai lieu"
    // Objective: verify flow is shared using a tokenized link and requested permission.
    const ownedFlow = { id: 'flow-share-01', userId: 'owner-share' };
    const shareResult = {
      id: 'flow-share-01',
      isPublic: true,
      shareToken: 'placeholder',
      sharePermission: 'VIEW',
    };

    prismaMock.flow.findUnique.mockResolvedValue(ownedFlow);
    prismaMock.flow.update.mockResolvedValue(shareResult);

    await serviceUnderTest.generateShareLink('owner-share', 'flow-share-01', 'VIEW');

    const updatePayload = prismaMock.flow.update.mock.calls[0][0].data;
    expect(updatePayload.isPublic).toBe(true);
    expect(updatePayload.sharePermission).toBe('VIEW');
    expect(updatePayload.shareToken).toMatch(/^[a-f0-9]{32}$/);
  });

  it('rejects shared-flow update when permission is VIEW only (rollback guard)', async () => {
    // Test Case ID: TC-2.3.2.3-003
    // Section mapping: 2.3.2.3 - "Chinh sua co so tri thuc"
    // Objective: verify collaborators cannot persist changes without EDIT permission.
    prismaMock.flow.findUnique.mockResolvedValue({
      id: 'flow-shared-locked',
      isPublic: true,
      sharePermission: 'VIEW',
      nodes: [],
      edges: [],
    });

    await expect(
      serviceUnderTest.updateSharedFlow(
        'token-view-only',
        'collaborator-001',
        { title: 'Unauthorized edit attempt' } as any,
        false,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Rollback/Integrity guard: no write path should execute after permission denial.
    expect(versionServiceMock.createVersionForCollaborator).not.toHaveBeenCalled();
    expect(prismaMock.flow.update).not.toHaveBeenCalled();
  });

  it('updates shared flow with EDIT permission and logs collaborator save', async () => {
    // Test Case ID: TC-2.3.2.3-004
    // Section mapping: 2.3.2.3 - "Chinh sua co so tri thuc"
    // Objective: verify collaborator manual save creates version/audit and persists updates.
    const sharedFlow = {
      id: 'flow-shared-01',
      userId: 'owner-01',
      isPublic: true,
      sharePermission: 'EDIT',
      nodes: [{ id: 'legacy-node' }],
      edges: [],
    };
    const collaboratorNodes = [{ id: 'collab-node' }];
    const updatePayload = { nodes: collaboratorNodes, edges: [], isManualSave: true };
    const persistedFlow = { ...sharedFlow, nodes: collaboratorNodes, edges: [] };

    prismaMock.flow.findUnique.mockResolvedValue(sharedFlow);
    versionServiceMock.createVersionForCollaborator.mockResolvedValue({ id: 'collab-version-01' });
    auditServiceMock.logSave.mockResolvedValue({ id: 'audit-collab-01' });
    auditServiceMock.detectAndLogChanges.mockResolvedValue(1);
    prismaMock.flow.update.mockResolvedValue(persistedFlow);

    const result = await serviceUnderTest.updateSharedFlow(
      'token-edit',
      'collaborator-100',
      updatePayload as any,
      true,
    );

    expect(result).toEqual(persistedFlow);
    expect(versionServiceMock.createVersionForCollaborator).toHaveBeenCalledWith(
      'flow-shared-01',
      'collaborator-100',
      collaboratorNodes,
      [],
      undefined,
      false,
    );
    await checkDB(
      () => prismaMock.flow.update.mock.calls[0][0],
      {
        where: { id: 'flow-shared-01' },
        data: { nodes: collaboratorNodes, edges: [] },
      },
    );
  });

  it('throws not found for invalid share token and does not read/write further', async () => {
    // Test Case ID: TC-2.3.1.7-002
    // Section mapping: 2.3.1.7 - "Chia se tai lieu"
    // Objective: verify invalid share token is rejected immediately.
    prismaMock.flow.findUnique.mockResolvedValue(null);

    await expect(serviceUnderTest.findByShareToken('invalid-token')).rejects.toBeInstanceOf(NotFoundException);
    expect(prismaMock.flow.update).not.toHaveBeenCalled();
  });
});
