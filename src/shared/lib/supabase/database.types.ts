export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.18';
  };
  public: {
    Tables: {
      broker_reports: {
        Row: {
          category: string;
          created_at: string;
          hospital_id: string;
          place: string | null;
          report_id: string;
          revision: number;
          room_id: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          category: string;
          created_at?: string;
          hospital_id: string;
          place?: string | null;
          report_id?: string;
          revision?: number;
          room_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          category?: string;
          created_at?: string;
          hospital_id?: string;
          place?: string | null;
          report_id?: string;
          revision?: number;
          room_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'broker_reports_hospital_fk';
            columns: ['hospital_id'];
            isOneToOne: false;
            referencedRelation: 'hospitals';
            referencedColumns: ['hospital_id'];
          },
          {
            foreignKeyName: 'broker_reports_room_same_hospital_fk';
            columns: ['hospital_id', 'room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['hospital_id', 'room_id'];
          },
        ];
      };
      checklist_items: {
        Row: {
          created_at: string;
          description_bn: string | null;
          description_en: string | null;
          hospital_id: string;
          is_active: boolean;
          item_id: string;
          name_bn: string;
          name_en: string;
          revision: number;
          slug: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description_bn?: string | null;
          description_en?: string | null;
          hospital_id: string;
          is_active?: boolean;
          item_id?: string;
          name_bn: string;
          name_en: string;
          revision?: number;
          slug: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description_bn?: string | null;
          description_en?: string | null;
          hospital_id?: string;
          is_active?: boolean;
          item_id?: string;
          name_bn?: string;
          name_en?: string;
          revision?: number;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'checklist_items_hospital_fk';
            columns: ['hospital_id'];
            isOneToOne: false;
            referencedRelation: 'hospitals';
            referencedColumns: ['hospital_id'];
          },
        ];
      };
      departments: {
        Row: {
          created_at: string;
          department_id: string;
          hospital_id: string;
          is_active: boolean;
          revision: number;
          name_bn: string;
          name_en: string;
          slug: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          department_id?: string;
          hospital_id: string;
          is_active?: boolean;
          revision?: number;
          name_bn: string;
          name_en: string;
          slug: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          department_id?: string;
          hospital_id?: string;
          is_active?: boolean;
          revision?: number;
          name_bn?: string;
          name_en?: string;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'departments_hospital_fk';
            columns: ['hospital_id'];
            isOneToOne: false;
            referencedRelation: 'hospitals';
            referencedColumns: ['hospital_id'];
          },
        ];
      };
      hospital_admins: {
        Row: {
          created_at: string;
          hospital_id: string;
          is_active: boolean;
          revision: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          hospital_id: string;
          is_active?: boolean;
          revision?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          hospital_id?: string;
          is_active?: boolean;
          revision?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'hospital_admins_hospital_fk';
            columns: ['hospital_id'];
            isOneToOne: false;
            referencedRelation: 'hospitals';
            referencedColumns: ['hospital_id'];
          },
        ];
      };
      hospitals: {
        Row: {
          created_at: string;
          helpline: string | null;
          helpline_verified_at: string | null;
          hospital_id: string;
          is_active: boolean;
          is_demo: boolean;
          map_latitude: number | null;
          map_longitude: number | null;
          map_target_type: string | null;
          map_verified_at: string | null;
          name_bn: string;
          name_en: string;
          revision: number;
          slug: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          helpline?: string | null;
          helpline_verified_at?: string | null;
          hospital_id?: string;
          is_active?: boolean;
          is_demo?: boolean;
          map_latitude?: number | null;
          map_longitude?: number | null;
          map_target_type?: string | null;
          map_verified_at?: string | null;
          name_bn: string;
          name_en: string;
          revision?: number;
          slug: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          helpline?: string | null;
          helpline_verified_at?: string | null;
          hospital_id?: string;
          is_active?: boolean;
          is_demo?: boolean;
          map_latitude?: number | null;
          map_longitude?: number | null;
          map_target_type?: string | null;
          map_verified_at?: string | null;
          name_bn?: string;
          name_en?: string;
          revision?: number;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      notices: {
        Row: {
          created_at: string;
          ends_at: string | null;
          hospital_id: string;
          is_active: boolean;
          message_bn: string;
          message_en: string;
          notice_id: string;
          notice_type: string;
          revision: number;
          room_id: string | null;
          starts_at: string;
          test_id: string | null;
          title_bn: string;
          title_en: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          ends_at?: string | null;
          hospital_id: string;
          is_active?: boolean;
          message_bn: string;
          message_en: string;
          notice_id?: string;
          notice_type?: string;
          revision?: number;
          room_id?: string | null;
          starts_at?: string;
          test_id?: string | null;
          title_bn: string;
          title_en: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ends_at?: string | null;
          hospital_id?: string;
          is_active?: boolean;
          message_bn?: string;
          message_en?: string;
          notice_id?: string;
          notice_type?: string;
          revision?: number;
          room_id?: string | null;
          starts_at?: string;
          test_id?: string | null;
          title_bn?: string;
          title_en?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notices_hospital_fk';
            columns: ['hospital_id'];
            isOneToOne: false;
            referencedRelation: 'hospitals';
            referencedColumns: ['hospital_id'];
          },
          {
            foreignKeyName: 'notices_room_same_hospital_fk';
            columns: ['hospital_id', 'room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['hospital_id', 'room_id'];
          },
          {
            foreignKeyName: 'notices_test_same_hospital_fk';
            columns: ['hospital_id', 'test_id'];
            isOneToOne: false;
            referencedRelation: 'tests';
            referencedColumns: ['hospital_id', 'test_id'];
          },
        ];
      };
      rooms: {
        Row: {
          building_name_bn: string;
          building_name_en: string;
          created_at: string;
          department_id: string | null;
          directions_bn: string | null;
          directions_en: string | null;
          floor_label_bn: string;
          floor_label_en: string;
          floor_number: number;
          hospital_id: string;
          is_active: boolean;
          landmark_bn: string | null;
          landmark_en: string | null;
          map_latitude: number | null;
          map_longitude: number | null;
          map_target_type: string | null;
          map_verified_at: string | null;
          name_bn: string;
          name_en: string;
          revision: number;
          room_id: string;
          room_number: string;
          slug: string;
          updated_at: string;
        };
        Insert: {
          building_name_bn: string;
          building_name_en: string;
          created_at?: string;
          department_id?: string | null;
          directions_bn?: string | null;
          directions_en?: string | null;
          floor_label_bn: string;
          floor_label_en: string;
          floor_number: number;
          hospital_id: string;
          is_active?: boolean;
          landmark_bn?: string | null;
          landmark_en?: string | null;
          map_latitude?: number | null;
          map_longitude?: number | null;
          map_target_type?: string | null;
          map_verified_at?: string | null;
          name_bn: string;
          name_en: string;
          revision?: number;
          room_id?: string;
          room_number: string;
          slug: string;
          updated_at?: string;
        };
        Update: {
          building_name_bn?: string;
          building_name_en?: string;
          created_at?: string;
          department_id?: string | null;
          directions_bn?: string | null;
          directions_en?: string | null;
          floor_label_bn?: string;
          floor_label_en?: string;
          floor_number?: number;
          hospital_id?: string;
          is_active?: boolean;
          landmark_bn?: string | null;
          landmark_en?: string | null;
          map_latitude?: number | null;
          map_longitude?: number | null;
          map_target_type?: string | null;
          map_verified_at?: string | null;
          name_bn?: string;
          name_en?: string;
          revision?: number;
          room_id?: string;
          room_number?: string;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'rooms_department_same_hospital_fk';
            columns: ['hospital_id', 'department_id'];
            isOneToOne: false;
            referencedRelation: 'departments';
            referencedColumns: ['hospital_id', 'department_id'];
          },
          {
            foreignKeyName: 'rooms_hospital_fk';
            columns: ['hospital_id'];
            isOneToOne: false;
            referencedRelation: 'hospitals';
            referencedColumns: ['hospital_id'];
          },
        ];
      };
      test_aliases: {
        Row: {
          alias: string;
          alias_id: string;
          created_at: string;
          hospital_id: string;
          language: string;
          test_id: string;
          updated_at: string;
        };
        Insert: {
          alias: string;
          alias_id?: string;
          created_at?: string;
          hospital_id: string;
          language: string;
          test_id: string;
          updated_at?: string;
        };
        Update: {
          alias?: string;
          alias_id?: string;
          created_at?: string;
          hospital_id?: string;
          language?: string;
          test_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'test_aliases_test_same_hospital_fk';
            columns: ['hospital_id', 'test_id'];
            isOneToOne: false;
            referencedRelation: 'tests';
            referencedColumns: ['hospital_id', 'test_id'];
          },
        ];
      };
      test_checklist_items: {
        Row: {
          created_at: string;
          hospital_id: string;
          item_id: string;
          test_id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          hospital_id: string;
          item_id: string;
          test_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          hospital_id?: string;
          item_id?: string;
          test_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'test_checklist_items_item_same_hospital_fk';
            columns: ['hospital_id', 'item_id'];
            isOneToOne: false;
            referencedRelation: 'checklist_items';
            referencedColumns: ['hospital_id', 'item_id'];
          },
          {
            foreignKeyName: 'test_checklist_items_test_same_hospital_fk';
            columns: ['hospital_id', 'test_id'];
            isOneToOne: false;
            referencedRelation: 'tests';
            referencedColumns: ['hospital_id', 'test_id'];
          },
        ];
      };
      test_preparations: {
        Row: {
          created_at: string;
          display_order: number;
          hospital_id: string;
          instruction_bn: string;
          instruction_en: string;
          preparation_id: string;
          test_id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          display_order: number;
          hospital_id: string;
          instruction_bn: string;
          instruction_en: string;
          preparation_id?: string;
          test_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_order?: number;
          hospital_id?: string;
          instruction_bn?: string;
          instruction_en?: string;
          preparation_id?: string;
          test_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'test_preparations_test_same_hospital_fk';
            columns: ['hospital_id', 'test_id'];
            isOneToOne: false;
            referencedRelation: 'tests';
            referencedColumns: ['hospital_id', 'test_id'];
          },
        ];
      };
      tests: {
        Row: {
          appointment_required: boolean | null;
          cost_amount: number | null;
          cost_type: string | null;
          created_at: string;
          department_id: string;
          explanation_bn: string;
          explanation_en: string;
          fasting_required: boolean | null;
          hospital_id: string;
          is_active: boolean;
          name_bn: string;
          name_en: string;
          operating_hours_bn: string | null;
          operating_hours_en: string | null;
          payment_room_id: string | null;
          price_source: string | null;
          price_verified_at: string | null;
          report_delivery_bn: string | null;
          report_delivery_en: string | null;
          revision: number;
          room_id: string | null;
          sample_collection_hours_bn: string | null;
          sample_collection_hours_en: string | null;
          slug: string;
          test_id: string;
          token_required: boolean | null;
          updated_at: string;
        };
        Insert: {
          appointment_required?: boolean | null;
          cost_amount?: number | null;
          cost_type?: string | null;
          created_at?: string;
          department_id: string;
          explanation_bn: string;
          explanation_en: string;
          fasting_required?: boolean | null;
          hospital_id: string;
          is_active?: boolean;
          name_bn: string;
          name_en: string;
          operating_hours_bn?: string | null;
          operating_hours_en?: string | null;
          payment_room_id?: string | null;
          price_source?: string | null;
          price_verified_at?: string | null;
          report_delivery_bn?: string | null;
          report_delivery_en?: string | null;
          revision?: number;
          room_id?: string | null;
          sample_collection_hours_bn?: string | null;
          sample_collection_hours_en?: string | null;
          slug: string;
          test_id?: string;
          token_required?: boolean | null;
          updated_at?: string;
        };
        Update: {
          appointment_required?: boolean | null;
          cost_amount?: number | null;
          cost_type?: string | null;
          created_at?: string;
          department_id?: string;
          explanation_bn?: string;
          explanation_en?: string;
          fasting_required?: boolean | null;
          hospital_id?: string;
          is_active?: boolean;
          name_bn?: string;
          name_en?: string;
          operating_hours_bn?: string | null;
          operating_hours_en?: string | null;
          payment_room_id?: string | null;
          price_source?: string | null;
          price_verified_at?: string | null;
          report_delivery_bn?: string | null;
          report_delivery_en?: string | null;
          revision?: number;
          room_id?: string | null;
          sample_collection_hours_bn?: string | null;
          sample_collection_hours_en?: string | null;
          slug?: string;
          test_id?: string;
          token_required?: boolean | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'tests_department_same_hospital_fk';
            columns: ['hospital_id', 'department_id'];
            isOneToOne: false;
            referencedRelation: 'departments';
            referencedColumns: ['hospital_id', 'department_id'];
          },
          {
            foreignKeyName: 'tests_hospital_fk';
            columns: ['hospital_id'];
            isOneToOne: false;
            referencedRelation: 'hospitals';
            referencedColumns: ['hospital_id'];
          },
          {
            foreignKeyName: 'tests_payment_room_same_hospital_fk';
            columns: ['hospital_id', 'payment_room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['hospital_id', 'room_id'];
          },
          {
            foreignKeyName: 'tests_room_same_hospital_fk';
            columns: ['hospital_id', 'room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['hospital_id', 'room_id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };

    Functions: {
      complete_staff_invite: {
        Args: {
          p_token_hash: string;
          p_user_id: string;
        };
        Returns: string;
      };
      create_staff_invite: {
        Args: {
          p_email: string;
          p_hospital_id: string;
          p_token_hash: string;
        };
        Returns: Json;
      };
      delete_staff_checklist_item: {
        Args: {
          p_expected_revision: number;
          p_hospital_id: string;
          p_item_id: string;
        };
        Returns: Json;
      };
      delete_staff_department: {
        Args: {
          p_department_id: string;
          p_expected_revision: number;
          p_hospital_id: string;
        };
        Returns: Json;
      };
      delete_staff_hospital: {
        Args: {
          p_expected_revision: number;
          p_hospital_id: string;
        };
        Returns: Json;
      };
      delete_staff_notice: {
        Args: {
          p_expected_revision: number;
          p_hospital_id: string;
          p_notice_id: string;
        };
        Returns: Json;
      };
      delete_staff_room: {
        Args: {
          p_expected_revision: number;
          p_hospital_id: string;
          p_room_id: string;
        };
        Returns: Json;
      };
      delete_staff_test: {
        Args: {
          p_expected_revision: number;
          p_hospital_id: string;
          p_test_id: string;
        };
        Returns: Json;
      };
      find_staff_user_by_email: {
        Args: {
          p_email: string;
        };
        Returns: Json;
      };
      get_hospital_admins: {
        Args: {
          p_hospital_id: string;
        };
        Returns: Json;
      };
      get_hospital_admin_membership: {
        Args: {
          p_hospital_id: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      get_staff_access: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_staff_hospital: {
        Args: {
          p_hospital_id: string;
        };
        Returns: Json;
      };
      get_staff_hospitals: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_staff_invite_by_token: {
        Args: {
          p_token_hash: string;
        };
        Returns: Json;
      };
      get_staff_invites: {
        Args: {
          p_hospital_id: string;
        };
        Returns: Json;
      };
      get_staff_broker_reports: {
        Args: {
          p_hospital_id: string;
          p_status: string | null;
          p_before_created_at: string | null;
          p_before_report_id: string | null;
          p_limit: number;
        };
        Returns: Json;
      };
      get_staff_checklist_items: {
        Args: {
          p_hospital_id: string;
        };
        Returns: Json;
      };
      get_staff_departments: {
        Args: {
          p_hospital_id: string;
        };
        Returns: Json;
      };
      get_staff_notices: {
        Args: {
          p_hospital_id: string;
        };
        Returns: Json;
      };
      get_staff_rooms: {
        Args: {
          p_hospital_id: string;
        };
        Returns: Json;
      };
      get_staff_test_aliases: {
        Args: {
          p_hospital_id: string;
          p_test_id: string;
        };
        Returns: Json;
      };
      get_staff_test_checklist_items: {
        Args: {
          p_hospital_id: string;
          p_test_id: string;
        };
        Returns: Json;
      };
      get_staff_test_preparations: {
        Args: {
          p_hospital_id: string;
          p_test_id: string;
        };
        Returns: Json;
      };
      get_staff_tests: {
        Args: {
          p_hospital_id: string;
        };
        Returns: Json;
      };
      get_super_admin_membership: {
        Args: {
          p_user_id: string;
        };
        Returns: Json;
      };
      revoke_staff_invite: {
        Args: {
          p_hospital_id: string;
          p_invite_id: string;
        };
        Returns: undefined;
      };
      save_staff_checklist_item: {
        Args: {
          p_hospital_id: string;
          p_item_id: string | null;
          p_slug: string;
          p_name_bn: string;
          p_name_en: string;
          p_description_bn: string | null;
          p_description_en: string | null;
          p_is_active: boolean;
          p_expected_revision: number | null;
        };
        Returns: Json;
      };
      save_staff_department: {
        Args: {
          p_hospital_id: string;
          p_department_id: string | null;
          p_slug: string;
          p_name_bn: string;
          p_name_en: string;
          p_is_active: boolean;
          p_expected_revision: number | null;
        };
        Returns: Json;
      };
      save_staff_hospital: {
        Args: {
          p_hospital_id: string | null;
          p_slug: string;
          p_name_bn: string;
          p_name_en: string;
          p_helpline: string | null;
          p_helpline_verified: boolean;
          p_map_latitude: number | null;
          p_map_longitude: number | null;
          p_map_target_type: string | null;
          p_map_verified_at: string | null;
          p_is_demo: boolean;
          p_is_active: boolean;
          p_expected_revision: number | null;
        };
        Returns: Json;
      };
      save_staff_notice: {
        Args: {
          p_hospital_id: string;
          p_notice_id: string | null;
          p_test_id: string | null;
          p_room_id: string | null;
          p_title_bn: string;
          p_title_en: string;
          p_message_bn: string;
          p_message_en: string;
          p_notice_type: string;
          p_starts_at: string | null;
          p_ends_at: string | null;
          p_is_active: boolean;
          p_expected_revision: number | null;
        };
        Returns: Json;
      };
      save_staff_room: {
        Args: {
          p_hospital_id: string;
          p_room_id: string | null;
          p_department_id: string | null;
          p_slug: string;
          p_name_bn: string;
          p_name_en: string;
          p_building_name_bn: string;
          p_building_name_en: string;
          p_floor_number: number;
          p_floor_label_bn: string;
          p_floor_label_en: string;
          p_room_number: string;
          p_landmark_bn: string | null;
          p_landmark_en: string | null;
          p_directions_bn: string | null;
          p_directions_en: string | null;
          p_is_active: boolean;
          p_map_latitude: number | null;
          p_map_longitude: number | null;
          p_map_target_type: string | null;
          p_map_verified_at: string | null;
          p_expected_revision: number | null;
        };
        Returns: Json;
      };
      save_staff_test: {
        Args: {
          p_hospital_id: string;
          p_test_id: string | null;
          p_department_id: string;
          p_room_id: string | null;
          p_payment_room_id: string | null;
          p_slug: string;
          p_name_bn: string;
          p_name_en: string;
          p_explanation_bn: string;
          p_explanation_en: string;
          p_operating_hours_bn: string | null;
          p_operating_hours_en: string | null;
          p_sample_collection_hours_bn: string | null;
          p_sample_collection_hours_en: string | null;
          p_report_delivery_bn: string | null;
          p_report_delivery_en: string | null;
          p_fasting_required: boolean | null;
          p_token_required: boolean | null;
          p_appointment_required: boolean | null;
          p_cost_type: string | null;
          p_cost_amount: number | null;
          p_price_source: string | null;
          p_price_verified: boolean;
          p_is_active: boolean;
          p_expected_revision: number | null;
        };
        Returns: Json;
      };
      save_staff_test_aliases: {
        Args: {
          p_hospital_id: string;
          p_test_id: string;
          p_expected_aliases: Json;
          p_aliases: Json;
        };
        Returns: Json;
      };
      save_staff_test_checklist_items: {
        Args: {
          p_hospital_id: string;
          p_test_id: string;
          p_expected_item_ids: string[];
          p_item_ids: string[];
        };
        Returns: Json;
      };
      save_staff_test_preparations: {
        Args: {
          p_hospital_id: string;
          p_test_id: string;
          p_expected_preparations: Json;
          p_preparations: Json;
        };
        Returns: Json;
      };
      set_hospital_admin_status: {
        Args: {
          p_hospital_id: string;
          p_user_id: string;
          p_is_active: boolean;
          p_expected_revision: number | null;
        };
        Returns: number;
      };
      set_super_admin_status: {
        Args: {
          p_user_id: string;
          p_is_active: boolean;
          p_expected_revision: number | null;
        };
        Returns: number;
      };
      set_staff_broker_report_status: {
        Args: {
          p_hospital_id: string;
          p_report_id: string;
          p_status: string;
          p_expected_revision: number;
        };
        Returns: Json;
      };
      submit_broker_report: {
        Args: {
          p_category: string;
          p_hospital_id: string;
          p_place?: string;
          p_room_id?: string;
        };
        Returns: string;
      };
    };

    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
