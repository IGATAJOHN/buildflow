import type { Section, SiteFiles, SiteTheme } from '../../types/domain';

type SiteRow = {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  description: string;
  status: 'draft' | 'published';
  theme: SiteTheme;
  current_version_id: string | null;
  published_snapshot: unknown;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

type PageRow = {
  id: string;
  site_id: string;
  title: string;
  path: string;
  position: number;
  is_home: boolean;
};

type SectionRow = {
  id: string;
  page_id: string;
  kind: Section['kind'];
  heading: string;
  body: string;
  position: number;
  visible: boolean;
  data: Section['data'];
};

type CreditPackRow = {
  id: string;
  name: string;
  credits: number;
  price_kobo: number;
  active: boolean;
  position: number;
};

type PurchaseRow = {
  id: string;
  owner_id: string | null;
  reference: string;
  pack_name: string;
  credits: number;
  price_kobo: number;
  status: 'pending' | 'paid' | 'refunded';
  is_test: boolean;
  created_at: string;
  paid_at: string | null;
};

type SiteVersionRow = {
  id: string;
  site_id: string;
  number: number;
  files: SiteFiles;
  summary: string;
  created_at: string;
};

type ChatMessageRow = {
  id: string;
  site_id: string;
  role: 'user' | 'assistant';
  content: string;
  version_id: string | null;
  created_at: string;
};

type GithubConnectionRow = {
  owner_id: string;
  login: string | null;
  repositories: { id: number; installationId: number; name: string; private: boolean }[];
  refreshed_at: string | null;
};

type GithubLinkRow = {
  site_id: string;
  repo_name: string;
  status: 'idle' | 'waiting' | 'conflict' | 'error';
  message: string;
  last_sha: string | null;
  last_version_id: string | null;
  synced_at: string | null;
  claimed_at: string | null;
};

export interface Database {
  public: {
    Tables: {
      sites: {
        Row: SiteRow;
        Insert: Partial<Omit<SiteRow, 'id' | 'created_at' | 'updated_at'>> & Pick<SiteRow, 'name' | 'slug'>;
        Update: Partial<Pick<SiteRow, 'name' | 'slug' | 'description' | 'theme'>>;
        Relationships: [];
      };
      pages: {
        Row: PageRow;
        Insert: Omit<PageRow, 'id'> & { id?: string };
        Update: Partial<Omit<PageRow, 'id'>>;
        Relationships: [];
      };
      sections: {
        Row: SectionRow;
        Insert: Omit<SectionRow, 'id'> & { id?: string };
        Update: Partial<Omit<SectionRow, 'id'>>;
        Relationships: [];
      };
      // Read-only for the browser; written by database functions.
      site_versions: { Row: SiteVersionRow; Insert: never; Update: never; Relationships: [] };
      chat_messages: { Row: ChatMessageRow; Insert: never; Update: never; Relationships: [] };
      credit_packs: { Row: CreditPackRow; Insert: never; Update: never; Relationships: [] };
      github_connections: { Row: GithubConnectionRow; Insert: never; Update: never; Relationships: [] };
      github_links: { Row: GithubLinkRow; Insert: never; Update: never; Relationships: [] };
      purchases: { Row: PurchaseRow; Insert: never; Update: never; Relationships: [] };
    };
    Views: Record<string, never>;
    Functions: {
      create_site_with_home: {
        Args: { p_name: string; p_slug: string };
        Returns: SiteRow[];
      };
      create_page_with_default_section: {
        Args: { p_site_id: string; p_title: string; p_path: string };
        Returns: PageRow[];
      };
      update_section_and_touch: {
        Args: {
          p_section_id: string;
          p_heading: string | null;
          p_body: string | null;
          p_visible: boolean | null;
          p_data: Section['data'] | null;
        };
        Returns: SectionRow[];
      };
      get_credits: {
        Args: Record<string, never>;
        Returns: { balance: number; free: number; free_days: number; free_left: number; bought_left: number; resets_at: string };
      };
      restore_version: {
        Args: { p_version_id: string };
        Returns: undefined;
      };
      create_section: {
        Args: { p_page_id: string; p_kind: Section['kind'] };
        Returns: SectionRow[];
      };
      delete_section: {
        Args: { p_section_id: string };
        Returns: undefined;
      };
      reorder_sections: {
        Args: { p_page_id: string; p_section_ids: string[] };
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}