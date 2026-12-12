import { CalendarEventCopyAdapter } from './calendar-event-copy.adapter';

const base = {
  clientTerm: 'paciente',
  clientName: 'Ana Rojas',
  professionalName: 'Dra. Pérez',
  branchName: 'Centro',
  depositState: 'none' as const,
  attended: false,
};

describe('CalendarEventCopyAdapter', () => {
  const copy = new CalendarEventCopyAdapter();

  it('titles the event with the service and the person served', () => {
    expect(
      copy.title({ serviceName: 'Consulta general', clientName: 'Ana Rojas' }),
    ).toBe('Consulta general - Ana Rojas');
  });

  it('titles the event with the service alone when the name is unknown', () => {
    expect(
      copy.title({ serviceName: 'Consulta general', clientName: null }),
    ).toBe('Consulta general');
    expect(
      copy.title({ serviceName: 'Consulta general', clientName: '  ' }),
    ).toBe('Consulta general');
  });

  it('uses the business word for the person served', () => {
    expect(copy.description(base)).toContain('Paciente: Ana Rojas');
    expect(copy.description({ ...base, clientTerm: 'clienta' })).toContain(
      'Clienta: Ana Rojas',
    );
  });

  it('names the branch and says it was booked with Nuvi', () => {
    const text = copy.description(base);

    expect(text).toContain('Sucursal: Centro');
    expect(text).toContain('Agendada con Nuvi');
  });

  it('states the deposit only when the appointment has one', () => {
    expect(copy.description(base)).not.toContain('Seña');
    expect(copy.description({ ...base, depositState: 'pending' })).toContain(
      'Seña: pendiente de verificación',
    );
    expect(copy.description({ ...base, depositState: 'verified' })).toContain(
      'Seña: verificada',
    );
  });

  it('marks an attended appointment', () => {
    expect(copy.description({ ...base, attended: true })).toContain(
      'Estado: atendida',
    );
    expect(copy.description(base)).not.toContain('Estado');
  });

  it('falls back when the person has no name yet', () => {
    expect(copy.description({ ...base, clientName: null })).toContain(
      'Paciente: sin nombre',
    );
  });
});
