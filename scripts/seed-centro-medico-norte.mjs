// Additive medical demo for a live (dev) database. Unlike SeedUseCase it never wipes
// anything: it creates "Centro Médico Norte" through the real HTTP API (so plan caps,
// trial subscription, validation and audit all apply) when it is missing, and fills the
// catalog only if the tenant has no professionals yet.
//
//   yarn seed:norte
//
// API_URL        base URL of the API (default http://localhost:3010/api/v1)
// SUPPORT_EMAIL / SUPPORT_PASSWORD  superadmin used to create the tenant
// FORCE=1        refill the catalog even when professionals already exist
const API = process.env.API_URL ?? 'http://localhost:3010/api/v1';
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL ?? 'soporte@nuvi.test';
const SUPPORT_PASSWORD = process.env.SUPPORT_PASSWORD ?? 'Secreta123';

const OWNER = {
  name: 'Dr. Marcos Aguilar',
  email: 'medico@norte.test',
  password: 'Secreta123',
  phone: '+59170002001',
};
const TENANT_NAME = 'Centro Médico Norte';
const SLUG = 'centro-medico-norte';

const HOURS = {
  branch: {
    mon: { start: '08:00', end: '18:00' },
    tue: { start: '08:00', end: '18:00' },
    wed: { start: '08:00', end: '18:00' },
    thu: { start: '08:00', end: '18:00' },
    fri: { start: '08:00', end: '18:00' },
    sat: { start: '08:00', end: '12:00' },
    sun: null,
  },
  morning: {
    mon: { start: '08:00', end: '16:00' },
    tue: { start: '08:00', end: '16:00' },
    wed: { start: '08:00', end: '16:00' },
    thu: { start: '08:00', end: '16:00' },
    fri: { start: '08:00', end: '16:00' },
    sat: { start: '08:00', end: '12:00' },
    sun: null,
  },
  late: {
    mon: { start: '10:00', end: '18:00' },
    tue: { start: '10:00', end: '18:00' },
    wed: { start: '10:00', end: '18:00' },
    thu: { start: '10:00', end: '18:00' },
    fri: { start: '10:00', end: '18:00' },
    sat: null,
    sun: null,
  },
};

const BRANCH = {
  name: 'Centro Médico Norte',
  slug: 'norte',
  address: 'Av. Blanco Galindo km 4, Cochabamba',
  phone: '+59144001234',
  weeklyHours: HOURS.branch,
};

const PROFESSIONALS = [
  {
    key: 'marcos',
    name: 'Dr. Marcos Aguilar',
    specialty: 'Medicina general',
    bio: 'Médico general con 12 años de experiencia en atención ambulatoria. Hace consultas, controles y chequeos de adultos.',
    weeklyHours: HOURS.morning,
  },
  {
    key: 'lucia',
    name: 'Dra. Lucía Camacho',
    specialty: 'Pediatría',
    bio: 'Pediatra. Atiende a niños y adolescentes, con controles de crecimiento y consultas por las enfermedades frecuentes de la infancia.',
    weeklyHours: HOURS.late,
  },
  {
    key: 'rosa',
    name: 'Lic. Rosa Choque',
    specialty: 'Enfermería',
    bio: 'Licenciada en enfermería. Se encarga de las curaciones, la vacunación, los inyectables y el control de signos vitales.',
    weeklyHours: HOURS.morning,
  },
];

const SERVICES = [
  {
    name: 'Consulta médica general',
    description:
      'Consulta médica ambulatoria con examen físico para adultos: evaluación de síntomas, control y orientación.',
    includes:
      'Entrevista clínica, examen físico y receta o indicaciones cuando el médico lo considera necesario. Si hace falta, el médico te deriva a una especialidad o a estudios.',
    excludes:
      'No incluye estudios de laboratorio ni imágenes, que se hacen aparte. No es atención de urgencias.',
    preparation:
      'Traer carnet de identidad, estudios y recetas anteriores y la lista de los medicamentos que tomás para mostrársela al médico.',
    keywords: ['consulta médica', 'médico general', 'medicina general'],
    durationMinutes: 30,
    price: '150.00',
    pros: ['marcos'],
  },
  {
    name: 'Consulta pediátrica',
    description:
      'Consulta para niños y adolescentes: control de crecimiento y consultas por enfermedades frecuentes de la infancia.',
    includes:
      'Entrevista con el adulto responsable, examen físico, peso y talla, y las indicaciones que defina la pediatra.',
    excludes:
      'No incluye vacunas ni estudios de laboratorio. No es atención de urgencias.',
    preparation:
      'Venir con un adulto responsable y traer el carnet de vacunación o de control del niño y estudios anteriores si los hay.',
    keywords: ['pediatría', 'niños', 'control del bebé', 'pediatra'],
    durationMinutes: 30,
    price: '150.00',
    pros: ['lucia'],
  },
  {
    name: 'Control de signos vitales',
    description: 'Control rápido de presión arterial, pulso, peso y talla.',
    includes:
      'Toma de presión arterial, pulso, peso y talla, con registro en tu ficha.',
    excludes:
      'No incluye consulta médica ni interpretación de los valores. Si necesitás que un médico los evalúe, reservá una consulta.',
    preparation: 'Venir con ropa cómoda que permita descubrir el brazo.',
    keywords: ['presión', 'control de presión', 'peso y talla'],
    durationMinutes: 15,
    price: '60.00',
    pros: ['rosa', 'marcos'],
  },
  {
    name: 'Curación de heridas simples',
    description:
      'Limpieza y curación de heridas pequeñas y cambio de apósitos, a cargo de la enfermera.',
    includes:
      'Limpieza de la herida, curación con material estéril y colocación de apósito.',
    excludes:
      'No incluye evaluación médica, recetas ni suturas. Las heridas grandes, profundas o con sangrado intenso se atienden en una guardia, no en el centro.',
    preparation:
      'Traer la indicación médica si la tenés y venir con ropa que deje libre la zona a curar.',
    keywords: ['curación', 'herida', 'apósito'],
    durationMinutes: 30,
    price: '80.00',
    pros: ['rosa'],
  },
  {
    name: 'Vacunación e inyectables',
    description:
      'Aplicación de vacunas e inyectables indicados por un médico, con registro en el carnet.',
    includes:
      'Aplicación de la vacuna o del inyectable, registro en el carnet de vacunación y un rato de observación en el centro después de aplicarla.',
    excludes:
      'No incluye consulta médica ni el costo de la vacuna o del medicamento, que se confirma al reservar.',
    preparation:
      'Traer el carnet de vacunación y la receta o indicación médica del inyectable. Los menores de edad deben venir con un adulto responsable.',
    keywords: ['vacuna', 'vacunación', 'inyección'],
    durationMinutes: 20,
    price: '90.00',
    pros: ['rosa'],
  },
];

const BUSINESS_DESCRIPTION = `Somos un centro médico ambulatorio en la zona norte de Cochabamba (Av. Blanco Galindo km 4). Atendemos solo con cita previa: medicina general para adultos, pediatría y enfermería (curaciones, vacunación, inyectables y control de signos vitales). Todo es atención ambulatoria; no internamos pacientes.

No atendemos urgencias ni emergencias: ante una urgencia hay que ir a una guardia o llamar a emergencias. No hacemos cirugías ni procedimientos invasivos. No tenemos laboratorio ni imágenes propios.

No damos diagnósticos, tratamientos ni interpretación de estudios por WhatsApp: eso se hace en consultorio con el profesional. Los medicamentos y las dosis los indica siempre el médico en la consulta.

Trabajamos de forma particular: no tenemos convenio directo con aseguradoras, pero entregamos factura y un recibo detallado de cada atención para que el paciente pueda gestionar su reembolso.

Los menores de edad deben venir con un adulto responsable. Pedimos traer carnet de identidad y, si los hay, estudios, recetas o el carnet de vacunación.

Aceptamos QR bancario, transferencia y efectivo. No aceptamos tarjeta. Hay estacionamiento propio para quienes tienen cita.`;

const FAQ = {
  ubicacion: 'Estamos en Av. Blanco Galindo km 4, zona norte de Cochabamba.',
  pagos:
    'Aceptamos QR bancario, transferencia y efectivo; no aceptamos tarjeta.',
  estacionamiento: 'Hay estacionamiento propio para quienes tienen cita.',
  llegada:
    'Te pedimos llegar 10 minutos antes de tu cita y traer tu carnet de identidad. Si vas a demorar, avisanos por WhatsApp.',
  cancelaciones: 'Podés cancelar o reagendar hasta 24 horas antes sin cargo.',
  urgencias:
    'No atendemos urgencias ni emergencias. Si es una urgencia, andá a una guardia o llamá a emergencias.',
  facturas:
    'Entregamos factura y un recibo detallado de cada atención. No tenemos convenio directo con aseguradoras.',
};

async function call(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  if (!res.ok) {
    const error = new Error(
      `${method} ${path} -> ${res.status} ${text.slice(0, 400)}`,
    );
    error.status = res.status;
    throw error;
  }
  return json;
}

const asList = (payload) =>
  Array.isArray(payload) ? payload : (payload?.data ?? payload?.items ?? []);

async function ownerToken() {
  try {
    return (
      await call('POST', '/auth/login', null, {
        email: OWNER.email,
        password: OWNER.password,
      })
    ).token;
  } catch (error) {
    if (error.status !== 401 && error.status !== 404) throw error;
    return null;
  }
}

async function ensureTenant() {
  const existing = await ownerToken();
  if (existing) {
    console.log(`Tenant already exists (${OWNER.email}).`);
    return existing;
  }

  const support = await call('POST', '/auth/login', null, {
    email: SUPPORT_EMAIL,
    password: SUPPORT_PASSWORD,
  });
  await call('POST', '/tenants', support.token, {
    name: TENANT_NAME,
    slug: SLUG,
    businessCategory: 'medical',
    owner: OWNER,
  });
  console.log(`Tenant created: ${TENANT_NAME} (${SLUG}), category medical.`);
  return ownerToken();
}

async function seedCatalog(token) {
  const professionals = asList(await call('GET', '/professionals', token));
  if (professionals.length > 0 && process.env.FORCE !== '1') {
    console.log(
      'Catalog already has professionals; skipping (FORCE=1 to refill).',
    );
    return;
  }

  const branches = asList(await call('GET', '/branches', token));
  const primary = branches.find((branch) => branch.isPrimary) ?? branches[0];
  if (!primary) throw new Error('The tenant has no branch');
  await call('PATCH', `/branches/${primary.id}`, token, BRANCH);

  const professionalIds = {};
  for (const { key, ...data } of PROFESSIONALS) {
    const created = await call('POST', '/professionals', token, data);
    professionalIds[key] = created.id;
    console.log(`Professional: ${created.name} (${created.specialty})`);
  }

  for (const { pros, ...data } of SERVICES) {
    const created = await call('POST', '/services', token, {
      ...data,
      professionalIds: pros.map((key) => professionalIds[key]),
    });
    await call(
      'PUT',
      `/branches/${primary.id}/services/${created.id}`,
      token,
      {},
    );
    console.log(`Service: ${created.name}`);
  }

  await call('PATCH', '/business-config', token, {
    businessDescription: BUSINESS_DESCRIPTION,
    faq: FAQ,
  });
  console.log('Business description and FAQ saved.');
}

const token = await ensureTenant();
await seedCatalog(token);
console.log(`Done. Log in as ${OWNER.email} / ${OWNER.password}`);
