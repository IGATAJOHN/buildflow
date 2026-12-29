import type { Section, SiteTheme } from '../../types/domain';

type SiteRow = {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  description: string;
  status: 'draft' | 'published';
  theme: SiteTheme;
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