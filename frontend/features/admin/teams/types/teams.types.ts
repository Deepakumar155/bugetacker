export interface TeamMember {
  user_id: string;
  name: string;
  email: string;
  is_lead: boolean;
  joined_at: string;
}

export interface Team {
  id: string;
  tenant_id: string;
  name: string;
  description?: string | null;
  is_active: boolean;
  created_by?: string | null;
  members_count: number;
  members?: TeamMember[];
  created_at: string;
  updated_at: string;
}

export interface TeamCreateValues {
  name: string;
  description?: string;
  member_ids?: string[];
  lead_id?: string;
  is_active?: boolean;
}

export interface TeamUpdateValues {
  name?: string;
  description?: string;
  member_ids?: string[];
  lead_id?: string;
  is_active?: boolean;
}
