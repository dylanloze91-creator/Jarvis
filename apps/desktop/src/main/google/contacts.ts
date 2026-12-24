import type { GoogleContact } from '@jarvis/core';
import type { GoogleWorkspaceContext } from './context.js';

const PEOPLE = 'https://people.googleapis.com/v1/people/me/connections';
const PAGE = 1_000;
const MAX_PAGES = 5;

type Typed = { value?: string; canonicalForm?: string; formattedValue?: string; formattedType?: string; type?: string };

interface Person {
  names?: { displayName?: string }[];
  nicknames?: { value?: string }[];
  phoneNumbers?: Typed[];
  emailAddresses?: Typed[];
  addresses?: Typed[];
  organizations?: { name?: string }[];
}

function typed(items: Typed[] | undefined): string[] {
  return (items ?? []).flatMap((item) => {
    const value = (item.formattedValue ?? item.value ?? '').replace(/\s*\n\s*/g, ', ').trim();
    const type = (item.formattedType ?? item.type ?? '').trim().toLowerCase();
    return value ? [type ? `${value} (${type})` : value] : [];
  });
}

/** Google Contacts, en lecture seule (25 décembre 2026) : la liste entière, triée ici par le nom dicté. */
export class ContactsService {
  constructor(private readonly ctx: GoogleWorkspaceContext) {}

  async all(): Promise<GoogleContact[]> {
    this.ctx.account.ensureRead('contacts');
    const contacts: GoogleContact[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const read = await this.ctx.api.json<{ connections?: Person[]; nextPageToken?: string }>('contacts', PEOPLE, {
        query: { personFields: 'names,nicknames,phoneNumbers,emailAddresses,addresses,organizations', pageSize: PAGE, pageToken },
      });
      for (const person of read?.connections ?? []) {
        contacts.push({
          name: person.names?.[0]?.displayName?.trim() ?? '',
          nicknames: (person.nicknames ?? []).flatMap((nickname) => nickname.value?.trim() || []),
          phones: typed(person.phoneNumbers),
          emails: typed(person.emailAddresses),
          addresses: typed(person.addresses),
          company: person.organizations?.[0]?.name?.trim() ?? '',
        });
      }
      pageToken = read?.nextPageToken;
      if (!pageToken) break;
    }
    return contacts;
  }
}
