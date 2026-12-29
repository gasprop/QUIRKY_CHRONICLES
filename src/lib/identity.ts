import data from '../../identity.json';

/**
 * The one place the site says who runs it. The About page, the footer, the help copy and
 * the structured data all read this file, so the name is never spelled two ways.
 */
export interface Identity {
  name: string;
  role: string;
  emails: string[];
  foundingDate: string;
  location: string;
  knowsAbout: string[];
  description: string;
  /** Other addresses the same thing is written down at. Profiles the person does not have are absent on purpose. */
  sameAs: { person: string[]; organization: string[] };
}

export const IDENTITY: Identity = data;
export const ABOUT_PATH = '/about';

/** The address a person is most likely to write to, used for the first mailto in a run of two. */
export const primaryEmail = (): string => IDENTITY.emails[0];
