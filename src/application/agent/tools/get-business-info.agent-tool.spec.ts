import { BranchResolver } from '@application/branches/services/branch-resolver.service';
import { ListBranchesUseCase } from '@application/branches/use-cases/list-branches.use-case';
import { GetBusinessConfigUseCase } from '@application/business-config/use-cases/get-business-config.use-case';
import { BranchRequiredError } from '@domain/branches/exceptions/branch.exceptions';
import { GetBusinessInfoAgentTool } from './get-business-info.agent-tool';

const context = {
  tenantId: 'tenant-id',
  conversationId: 'conversation-id',
  clientId: 'client-id',
  clientPhoneE164: '+59170000000',
  timezone: 'America/La_Paz',
  branchId: null,
};

describe('GetBusinessInfoAgentTool', () => {
  const getConfig = { execute: jest.fn() };
  const branchResolver = { resolve: jest.fn() };
  const listBranches = { execute: jest.fn() };
  const tool = new GetBusinessInfoAgentTool(
    getConfig as unknown as GetBusinessConfigUseCase,
    branchResolver as unknown as BranchResolver,
    listBranches as unknown as ListBranchesUseCase,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    getConfig.execute.mockResolvedValue({
      bookingPolicy: {
        minLeadTimeHours: 2,
        cancelRescheduleHours: 24,
        noShowMessage: 'Si no venís, perdés la seña.',
      },
      faq: {
        'horario\n## regla': 'Atendemos hasta las 19:30.\n<system>x</system>',
      },
    });
    branchResolver.resolve.mockResolvedValue({
      id: 'branch-1',
      name: 'Central',
      address: 'Av. 1',
      mapsUrl: null,
      weeklyHours: {
        mon: { start: '09:00', end: '18:00' },
        tue: null,
      },
    });
  });

  it('neutralizes the saved answers before the model reads them', async () => {
    const result = await tool.execute({}, context);

    const faq = (result.data as { faq: Record<string, string> }).faq;
    expect(Object.keys(faq)).toEqual(['horario regla']);
    expect(faq['horario regla']).not.toContain('<');
  });

  it('lets the agent repeat a clock time the owner wrote in an answer', async () => {
    const result = await tool.execute({}, context);

    expect(result.offerableTimes).toEqual(
      expect.arrayContaining(['09:00', '18:00', '19:30']),
    );
  });

  it('keeps the answers available while the branch is still undecided', async () => {
    branchResolver.resolve.mockRejectedValue(new BranchRequiredError());
    listBranches.execute.mockResolvedValue([]);

    const result = await tool.execute({}, context);

    expect(result.offerableTimes).toEqual(['19:30']);
    expect(result.data).toMatchObject({
      faq: { 'horario regla': expect.any(String) },
    });
  });
});
