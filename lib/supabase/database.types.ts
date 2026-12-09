/**
 * Supabase Database types.
 * Prefer regenerating with:
 *   supabase gen types typescript --local > lib/supabase/database.types.ts
 * when the local Supabase stack is available.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Plan = "free" | "starter" | "pro" | "premium" | "team" | "business";

export type BillingSubscription = {
  id: string;
  user_id: string;
  paddle_customer_id: string;
  paddle_subscription_id: string;
  price_id: string;
  paddle_event_at: string | null;
  paid_access_plan: "starter" | "pro" | "team" | "business" | null;
  paid_access_until: string | null;
  plan_key: "free" | "starter" | "pro" | "team" | "business";
  status: "trialing" | "active" | "past_due" | "canceled" | "paused";
  canceled_at: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  trial_end: string | null;
  cancel_at_period_end: boolean;
  created_at: string;
  updated_at: string;
};

export type IngredientUnit = "g" | "kg" | "ml" | "l" | "kom" | "pak";

export type Database = {
  public: {
    Tables: {
      legal_consents: {
        Row: { id: string; user_id: string; document: string; version: string; accepted_at: string; withdrawn_at: string | null };
        Insert: { id?: string; user_id: string; document: string; version: string; accepted_at?: string; withdrawn_at?: string | null };
        Update: { id?: string; user_id?: string; document?: string; version?: string; accepted_at?: string; withdrawn_at?: string | null };
        Relationships: [];
      };
      team_messages: {
        Row: { id: string; workspace_id: string; user_id: string; body: string; created_at: string };
        Insert: { workspace_id: string; body: string };
        Update: Record<string, never>;
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          full_name: string;
          plan: Plan;
          paddle_customer_id: string | null;
          plan_expires_at: string | null;
          pilot_requested_at: string | null;
          avatar_version: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          plan?: Plan;
          paddle_customer_id?: string | null;
          plan_expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          plan?: Plan;
          paddle_customer_id?: string | null;
          plan_expires_at?: string | null;
          avatar_version?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_id_fkey";
            columns: ["id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      subscriptions: {
        Row: BillingSubscription;
        Insert: Pick<BillingSubscription, "user_id" | "plan_key" | "status" | "paddle_customer_id" | "paddle_subscription_id"> &
          Partial<BillingSubscription>;
        Update: Partial<BillingSubscription>;
        Relationships: [];
      };
      paddle_checkout_authorizations: {
        Row: { transaction_id: string; user_id: string; customer_id: string; price_id: string; subscription_id: string | null };
        Insert: { transaction_id: string; user_id: string; customer_id: string; price_id: string; subscription_id?: string | null };
        Update: { subscription_id?: string | null };
        Relationships: [];
      };
      paddle_released_customers: {
        Row: { customer_id: string; former_user_id: string };
        Insert: { customer_id: string; former_user_id: string };
        Update: { former_user_id?: string };
        Relationships: [];
      };
      billing_events: {
        Row: { id: string; event_type: string; received_at: string };
        Insert: { id: string; event_type: string; received_at?: string };
        Update: never;
        Relationships: [];
      };
      venues: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          po_message_template: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          po_message_template?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "venues_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ingredients: {
        Row: {
          id: string;
          venue_id: string;
          name: string;
          unit: IngredientUnit;
          price: number;
          waste_percent: number;
          notes: string | null;
          /** Optimistic lock token; bumped by trigger on UPDATE. */
          version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          venue_id: string;
          name: string;
          unit: IngredientUnit;
          price?: number;
          waste_percent?: number;
          notes?: string | null;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          venue_id?: string;
          name?: string;
          unit?: IngredientUnit;
          price?: number;
          waste_percent?: number;
          notes?: string | null;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ingredients_venue_id_fkey";
            columns: ["venue_id"];
            isOneToOne: false;
            referencedRelation: "venues";
            referencedColumns: ["id"];
          },
        ];
      };
      ingredient_price_history: {
        Row: {
          id: string;
          ingredient_id: string;
          price: number;
          recorded_at: string;
        };
        Insert: {
          id?: string;
          ingredient_id: string;
          price: number;
          recorded_at?: string;
        };
        Update: {
          id?: string;
          ingredient_id?: string;
          price?: number;
          recorded_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ingredient_price_history_ingredient_id_fkey";
            columns: ["ingredient_id"];
            isOneToOne: false;
            referencedRelation: "ingredients";
            referencedColumns: ["id"];
          },
        ];
      };
      recipes: {
        Row: {
          id: string;
          venue_id: string;
          name: string;
          description: string | null;
          portions: number;
          selling_price: number;
          version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          venue_id: string;
          name: string;
          description?: string | null;
          portions?: number;
          selling_price?: number;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          venue_id?: string;
          name?: string;
          description?: string | null;
          portions?: number;
          selling_price?: number;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recipes_venue_id_fkey";
            columns: ["venue_id"];
            isOneToOne: false;
            referencedRelation: "venues";
            referencedColumns: ["id"];
          },
        ];
      };
      recipe_items: {
        Row: {
          id: string;
          recipe_id: string;
          ingredient_id: string;
          quantity: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          recipe_id: string;
          ingredient_id: string;
          quantity: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          recipe_id?: string;
          ingredient_id?: string;
          quantity?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recipe_items_recipe_id_fkey";
            columns: ["recipe_id"];
            isOneToOne: false;
            referencedRelation: "recipes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recipe_items_ingredient_id_fkey";
            columns: ["ingredient_id"];
            isOneToOne: false;
            referencedRelation: "ingredients";
            referencedColumns: ["id"];
          },
        ];
      };
      checklist_templates: {
        Row: {
          id: string;
          venue_id: string;
          name: string;
          items: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          venue_id: string;
          name: string;
          items?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          venue_id?: string;
          name?: string;
          items?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "checklist_templates_venue_id_fkey";
            columns: ["venue_id"];
            isOneToOne: false;
            referencedRelation: "venues";
            referencedColumns: ["id"];
          },
        ];
      };
      checklist_runs: {
        Row: {
          id: string;
          venue_id: string;
          template_id: string;
          user_id: string;
          status: "active" | "completed";
          checked_item_ids: Json;
          started_at: string;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          venue_id: string;
          template_id: string;
          user_id: string;
          status?: "active" | "completed";
          checked_item_ids?: Json;
          started_at?: string;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          venue_id?: string;
          template_id?: string;
          user_id?: string;
          status?: "active" | "completed";
          checked_item_ids?: Json;
          started_at?: string;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "checklist_runs_venue_id_fkey";
            columns: ["venue_id"];
            isOneToOne: false;
            referencedRelation: "venues";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checklist_runs_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "checklist_templates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checklist_runs_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      shift_checklist_items: {
        Row: {
          run_id: string;
          item_id: string;
          checked: boolean;
          checked_by: string | null;
          checked_at: string | null;
          updated_at: string;
        };
        Insert: {
          run_id: string;
          item_id: string;
          checked?: boolean;
          checked_by?: string | null;
          checked_at?: string | null;
          updated_at?: string;
        };
        Update: {
          run_id?: string;
          item_id?: string;
          checked?: boolean;
          checked_by?: string | null;
          checked_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shift_checklist_items_run_id_fkey";
            columns: ["run_id"];
            isOneToOne: false;
            referencedRelation: "checklist_runs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shift_checklist_items_checked_by_fkey";
            columns: ["checked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_level_locations: {
        Row: {
          id: string;
          stock_level_id: string;
          location: string | null;
          qty: number;
          updated_at: string;
        };
        Insert: {
          id?: string;
          stock_level_id: string;
          location?: string | null;
          qty?: number;
          updated_at?: string;
        };
        Update: {
          id?: string;
          stock_level_id?: string;
          location?: string | null;
          qty?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_level_locations_stock_level_id_fkey";
            columns: ["stock_level_id"];
            isOneToOne: false;
            referencedRelation: "stock_levels";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_levels: {
        Row: {
          id: string;
          venue_id: string;
          ingredient_id: string;
          qty: number;
          min_qty: number;
          storage_location: string | null;
          used_today: number;
          used_on: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          venue_id: string;
          ingredient_id: string;
          qty?: number;
          min_qty?: number;
          storage_location?: string | null;
          used_today?: number;
          used_on?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          venue_id?: string;
          ingredient_id?: string;
          qty?: number;
          min_qty?: number;
          storage_location?: string | null;
          used_today?: number;
          used_on?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_levels_venue_id_fkey";
            columns: ["venue_id"];
            isOneToOne: false;
            referencedRelation: "venues";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_levels_ingredient_id_fkey";
            columns: ["ingredient_id"];
            isOneToOne: false;
            referencedRelation: "ingredients";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_moves: {
        Row: {
          id: string;
          venue_id: string;
          ingredient_id: string;
          type: "dopuna" | "prodaja" | "otpis" | "korekcija";
          qty_delta: number;
          unit_cost: number | null;
          reason: string | null;
          note: string | null;
          sale_id: string | null;
          user_id: string | null;
          undone: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          venue_id: string;
          ingredient_id: string;
          type: "dopuna" | "prodaja" | "otpis" | "korekcija";
          qty_delta: number;
          unit_cost?: number | null;
          reason?: string | null;
          note?: string | null;
          sale_id?: string | null;
          user_id?: string | null;
          undone?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          venue_id?: string;
          ingredient_id?: string;
          type?: "dopuna" | "prodaja" | "otpis" | "korekcija";
          qty_delta?: number;
          unit_cost?: number | null;
          reason?: string | null;
          note?: string | null;
          sale_id?: string | null;
          user_id?: string | null;
          undone?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_moves_venue_id_fkey";
            columns: ["venue_id"];
            isOneToOne: false;
            referencedRelation: "venues";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_moves_ingredient_id_fkey";
            columns: ["ingredient_id"];
            isOneToOne: false;
            referencedRelation: "ingredients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_moves_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      set_marketing_consent: {
        Args: { p_version: string; p_opt_in: boolean };
        Returns: undefined;
      };
      plan_member_limit: {
        Args: { p_plan: string };
        Returns: number;
      };
      apply_paddle_subscription: {
        Args: { p_event_id: string; p_occurred_at: string; p_transaction_id: string | null; p_subscription: Json; p_event_type?: string };
        Returns: string;
      };
      claim_billing_lock: { Args: { p_key: string; p_token: string }; Returns: boolean };
      auth_rate_limit_hit: {
        Args: { p_bucket: string; p_key_hash: string; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      authorize_billing_account_deletion: {
        Args: { p_user_id: string; p_session_id: string; p_token: string };
        Returns: boolean;
      };
      delete_billing_account: {
        Args: { p_user_id: string; p_session_id: string; p_token: string };
        Returns: boolean;
      };
      release_billing_lock: { Args: { p_key: string; p_token: string }; Returns: undefined };
      record_stock_adjustment: {
        Args: { p_venue_id: string; p_type: string; p_lines: Json };
        Returns: undefined;
      };
      apply_stock_restock: {
        Args: { p_venue_id: string; p_lines: Json };
        Returns: undefined;
      };
      apply_stock_sale: {
        Args: { p_venue_id: string; p_lines: Json; p_allow_negative?: boolean };
        Returns: string;
      };
      undo_stock_sale: {
        Args: { p_venue_id: string; p_sale_id: string };
        Returns: undefined;
      };
      replace_recipe_items: {
        Args: { p_recipe_id: string; p_items: Json };
        Returns: { id: string; ingredient_id: string; quantity: number }[];
      };
      get_entitlements: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      is_venue_owner: {
        Args: { p_venue_id: string };
        Returns: boolean;
      };
      restock_ingredient: {
        Args: { p_ingredient_id: string; p_new_price: number; p_note?: string | null };
        Returns: Database["public"]["Tables"]["ingredients"]["Row"];
      };
      upsert_shift_checklist_item: {
        Args: { p_run_id: string; p_item_id: string; p_checked: boolean };
        Returns: Database["public"]["Tables"]["shift_checklist_items"]["Row"];
      };
      record_manual_sale: {
        Args: { p_venue_id: string; p_sale_id: string; p_lines: { recipe_id: string; portions: number }[] };
        Returns: number;
      };
      undo_manual_sale: {
        Args: { p_venue_id: string; p_sale_id: string };
        Returns: number;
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

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];

export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];

export type Profile = Tables<"profiles">;
export type Venue = Tables<"venues">;
export type Ingredient = Tables<"ingredients">;
export type IngredientPriceHistory = Tables<"ingredient_price_history">;
export type Recipe = Tables<"recipes">;
export type RecipeItem = Tables<"recipe_items">;
export type ChecklistTemplate = Tables<"checklist_templates">;
export type ChecklistRun = Tables<"checklist_runs">;
export type ChecklistRunStatus = ChecklistRun["status"];
export type StockLevel = Tables<"stock_levels">;
export type StockMoveRow = Tables<"stock_moves">;
export type StockMoveTypeDb = StockMoveRow["type"];
