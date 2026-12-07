import { projectToolResultForModel } from './project-tool-result-for-model';

describe('projectToolResultForModel', () => {
  it('keeps exact-time choices and booking payloads intact', () => {
    const availability = projectToolResultForModel('find_availability', {
      status: 'success',
      summary: '3 horarios',
      nextActions: ['a', 'b', 'c'],
      data: {
        mode: 'resolve_exact_time',
        preferred: null,
        dayLabel: 'martes',
        options: [
          {
            startsAt: '2026-08-18T15:00:00.000Z',
            label: '15:00',
            professionalId: 'p1',
            professionalName: 'Ana',
            branchId: 'b1',
            branchName: 'Centro',
            extra: 'drop-me',
          },
        ],
        unavailableDays: [
          { label: 'domingo', reason: 'closed', detail: 'largo' },
        ],
        nextAvailable: null,
        clientChoosesProfessional: false,
      },
    });

    expect(availability.nextActions).toEqual(['a', 'b', 'c']);
    expect(availability.data).toMatchObject({
      dayLabel: 'martes',
      options: [
        {
          label: '15:00',
          professionalId: 'p1',
          branchId: 'b1',
        },
      ],
    });
    expect(
      (availability.data as { unavailableDays: { detail?: string }[] })
        .unavailableDays[0].detail,
    ).toBe('largo');

    const booking = projectToolResultForModel('book_appointment', {
      status: 'success',
      summary: 'ok',
      data: { appointmentId: 'a1', branchId: 'b1' },
    });
    expect(booking.data).toEqual({ appointmentId: 'a1', branchId: 'b1' });
  });

  it('keeps the booking question ids and professional names of list_services', () => {
    const projected = projectToolResultForModel('list_services', {
      status: 'success',
      summary: '1 servicio',
      data: [
        {
          id: 's1',
          name: 'Limpieza facial',
          durationMinutes: 60,
          price: 'Bs 200',
          requiresDeposit: false,
          depositAmount: null,
          professionalNames: ['Ana'],
          branchNames: ['Centro'],
          bookingQuestions: [
            { id: 'q1', prompt: '¿Alergias?', kind: 'text', isRequired: true },
          ],
          drop: 'me',
        },
      ],
    });

    expect(projected.data).toEqual([
      {
        id: 's1',
        name: 'Limpieza facial',
        durationMinutes: 60,
        price: 'Bs 200',
        requiresDeposit: false,
        professionalNames: ['Ana'],
        branchNames: ['Centro'],
        bookingQuestions: [
          { id: 'q1', prompt: '¿Alergias?', kind: 'text', isRequired: true },
        ],
      },
    ]);
  });

  it('keeps the opening hours of get_business_info', () => {
    const hours = { mon: { start: '09:00', end: '18:00' }, sun: null };
    const projected = projectToolResultForModel('get_business_info', {
      status: 'success',
      summary: 'ok',
      data: {
        branch: {
          id: 'b1',
          name: 'Centro',
          address: 'Calle 1',
          mapsUrl: null,
          businessHours: hours,
        },
        bookingPolicy: { minLeadTimeHours: 2 },
        faq: { pagos: 'QR' },
      },
    });

    expect(projected.data).toMatchObject({
      branch: { name: 'Centro', businessHours: hours },
      faq: { pagos: 'QR' },
    });
  });

  it('keeps the professional fields the agent may describe', () => {
    const projected = projectToolResultForModel('list_professionals', {
      status: 'success',
      summary: '1 profesional',
      data: [
        {
          id: 'p1',
          name: 'Ana',
          workingDays: ['lunes'],
          branchNames: ['Centro'],
          specialty: 'Dermatología',
          bio: 'Diez años de experiencia.',
          drop: 'me',
        },
      ],
    });

    expect(projected.data).toEqual([
      {
        id: 'p1',
        name: 'Ana',
        workingDays: ['lunes'],
        branchNames: ['Centro'],
        specialty: 'Dermatología',
        bio: 'Diez años de experiencia.',
      },
    ]);
  });

  it('exposes only day parts for broad searches and segments for one day', () => {
    const broad = projectToolResultForModel('find_availability', {
      status: 'success',
      summary: 'días',
      data: {
        mode: 'choose_day_and_period',
        requestedPeriod: null,
        days: Array.from({ length: 10 }, (_, index) => ({
          label: `día ${index}`,
          periods: ['mañana', 'tarde'],
        })),
        options: [{ label: '09:00' }],
        clientChoosesProfessional: true,
      },
    });
    const schedule = projectToolResultForModel('find_availability', {
      status: 'success',
      summary: 'segmentos',
      data: {
        mode: 'show_day_schedule',
        dayLabel: 'martes',
        segments: [
          { kind: 'range', from: '09:00', to: '11:00' },
          { kind: 'times', times: [{ label: '15:15' }] },
        ],
        options: [{ label: '12:00' }],
        clientChoosesProfessional: true,
      },
    });

    expect((broad.data as { days: unknown[] }).days).toHaveLength(7);
    expect(broad.data).not.toHaveProperty('options');
    expect(schedule.data).toMatchObject({
      mode: 'show_day_schedule',
      dayLabel: 'martes',
      segments: [
        { kind: 'range', from: '09:00', to: '11:00' },
        { kind: 'times', times: [{ label: '15:15' }] },
      ],
    });
    expect(schedule.data).not.toHaveProperty('options');
  });

  it('keeps the texts of a service and drops fields nobody whitelisted', () => {
    const projected = projectToolResultForModel('get_service_details', {
      status: 'success',
      summary: 'Detalles',
      data: {
        id: 'service-1',
        name: 'Limpieza facial',
        durationMinutes: 60,
        price: 'Bs 200',
        includes: 'Mascarilla',
        excludes: null,
        preparation: 'Sin maquillaje',
        professionals: [{ id: 'p1', name: 'Camila', specialty: 'Esteticista' }],
        internalNote: 'no debe llegar',
      },
    });

    expect(projected.data).toMatchObject({
      id: 'service-1',
      includes: 'Mascarilla',
      preparation: 'Sin maquillaje',
      professionals: [{ id: 'p1', name: 'Camila', specialty: 'Esteticista' }],
    });
    expect(projected.data).not.toHaveProperty('internalNote');
  });

  it('keeps the specialty and bio list_professionals returns', () => {
    const projected = projectToolResultForModel('list_professionals', {
      status: 'success',
      summary: '1',
      data: [
        {
          id: 'p1',
          name: 'Camila',
          specialty: 'Esteticista',
          bio: 'Diez años de experiencia',
          workingDays: ['lunes'],
          avatarStorageKey: 'secret',
        },
      ],
    });

    expect(projected.data).toEqual([
      {
        id: 'p1',
        name: 'Camila',
        specialty: 'Esteticista',
        bio: 'Diez años de experiencia',
        workingDays: ['lunes'],
      },
    ]);
  });
});
