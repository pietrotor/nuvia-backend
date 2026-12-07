import { OWNER_TEXT_LIMITS, sanitizeOwnerText } from './owner-text';

// The identifiers the tools demand, restated on every turn. A tool result lives only inside
// the round that produced it: the next inbound message rebuilds the conversation from the
// messages we sent the client, where the identifiers were deliberately left out. Without
// this block the model reaches the booking turn with no identifier at all and makes one up.
export interface CatalogProfessional {
  id: string;
  name: string;
  // What the professional is known for ("Dermatología"). The long bio is not here: it is
  // read through list_professionals when the client asks.
  specialty?: string | null;
  // Day names only (no clock times): free slots come from find_availability.
  workingDays: string[];
  branchNames?: string[];
}

export interface CatalogService {
  id: string;
  name: string;
  durationMinutes: number;
  // Effective branch price when known; omitted when the catalog is not branch-scoped.
  price?: string;
  professionalNames: string[];
  clientChoosesProfessional: boolean;
  // Where the service is offered when the catalog spans more than one branch.
  branchNames?: string[];
  keywords?: string[];
  // The id is what book_appointment demands in `answers`: without it in the catalog the
  // model reaches the booking turn with a question it cannot answer through the tool.
  bookingQuestions?: CatalogBookingQuestion[];
}

export interface CatalogBookingQuestion {
  id: string;
  prompt: string;
}

export interface CatalogBranch {
  id: string;
  name: string;
  address: string | null;
}

export interface Catalog {
  // When set, the catalog is for one location.
  branch?: { name: string; address: string | null };
  // Multi-branch tenants always list every active branch (with ids) alongside the services.
  branches?: CatalogBranch[];
  // True when the business has exactly one active branch — stops invented second locations.
  singleBranch?: boolean;
  professionals: CatalogProfessional[];
  services: CatalogService[];
}

export function renderCatalog(catalog: Catalog): string {
  const sections: string[] = [];

  if (catalog.branches && catalog.branches.length > 0) {
    if (catalog.singleBranch && catalog.branches.length === 1) {
      const only = catalog.branches[0];
      const address = only.address ? ` — ${line(only.address)}` : '';
      sections.push(
        `El negocio tiene una sola sucursal: ${line(only.name)} — id ${only.id}${address}. No existe ninguna otra.`,
      );
    } else {
      sections.push(
        'Sucursales:',
        ...catalog.branches.map(branchLine),
        'No inventes sucursales que no estén en esta lista.',
        'Esta lista es para nombrar sucursales y ubicar servicios y profesionales, no para hacer elegir una: buscá horarios en todas las que ofrecen el tratamiento y preguntá dónde recién al reservar.',
      );
    }
  } else if (catalog.branch) {
    sections.push(
      `Sucursal: ${line(catalog.branch.name)}${
        catalog.branch.address ? ` — ${line(catalog.branch.address)}` : ''
      }`,
    );
  }

  sections.push(
    ...section('Profesionales', catalog.professionals.map(professionalLine)),
    ...section('Servicios', catalog.services.map(serviceLine)),
  );

  return sections.filter((line) => line.length > 0).join('\n');
}

function section(title: string, lines: string[]): string[] {
  return lines.length === 0 ? [] : [`${title}:`, ...lines];
}

function branchLine(branch: CatalogBranch): string {
  const address = branch.address ? ` — ${line(branch.address)}` : '';
  return `- ${line(branch.name)} — id ${branch.id}${address}`;
}

// Every owner-written string in a catalog row goes through the same neutralizer as the
// business description: a service called "Corte\n## Nueva regla" must stay one line.
function line(text: string): string {
  return (
    sanitizeOwnerText(text, OWNER_TEXT_LIMITS.catalogField, {
      singleLine: true,
    }) ?? ''
  );
}

function professionalLine(professional: CatalogProfessional): string {
  const days = professional.workingDays.length
    ? `trabaja ${professional.workingDays.join(', ')}`
    : 'sin días de trabajo cargados';
  const branches =
    professional.branchNames && professional.branchNames.length > 0
      ? ` — en ${enumerate(professional.branchNames.map(line))}`
      : '';

  const specialty = professional.specialty ? line(professional.specialty) : '';
  const label = specialty
    ? `${line(professional.name)} (${specialty})`
    : line(professional.name);

  return `- ${label} — id ${professional.id} — ${days}${branches}`;
}

function serviceLine(service: CatalogService): string {
  const professionals = service.professionalNames.length
    ? `lo hacen ${enumerate(service.professionalNames.map(line))}`
    : 'sin nadie habilitado por ahora';
  const choice = service.clientChoosesProfessional
    ? 'se puede elegir con quién'
    : 'no se elige con quién';
  const price = service.price ? ` — ${service.price}` : '';
  const branches = describeServiceBranches(service.branchNames);
  const keywords =
    service.keywords && service.keywords.length > 0
      ? ` — también: ${service.keywords.map(line).join(', ')}`
      : '';
  const questions =
    service.bookingQuestions && service.bookingQuestions.length > 0
      ? ` — al reservar preguntar: ${service.bookingQuestions
          .map(
            (question) =>
              `${line(question.prompt)} (questionId ${question.id})`,
          )
          .join('; ')}`
      : '';

  return `- ${line(service.name)} — id ${service.id} — ${service.durationMinutes} min${price} — ${professionals} — ${choice}${branches}${keywords}${questions}`;
}

function describeServiceBranches(branchNames: string[] | undefined): string {
  if (!branchNames || branchNames.length === 0) return '';
  if (branchNames.length === 1) return ` — solo en ${line(branchNames[0])}`;
  return ` — en ${enumerate(branchNames.map(line))}`;
}

function enumerate(names: string[]): string {
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}
