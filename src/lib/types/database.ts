// Generated: mcp__claude_ai_Supabase__generate_typescript_types against
// bihgcdceovfettoxmgme (public schema, shared with DailyGold). Regenerate
// after any migration instead of hand-editing.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      categories: {
        Row: {
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      consignments: {
        Row: {
          counterparty_name: string
          created_at: string
          created_by: string | null
          device_unit_id: string
          direction: string
          gross_sale_amount: number | null
          id: string
          imei_snapshot: string
          listed_price: number
          model_snapshot: string
          paid_at: string | null
          paid_by: string | null
          partner_share: number | null
          payout_method: string | null
          reported_at: string | null
          reported_by: string | null
          returned_at: string | null
          returned_by: string | null
          sale_id: string | null
          settled_at: string | null
          settled_by: string | null
          sold_at: string | null
          status: string
        }
        Insert: {
          counterparty_name: string
          created_at?: string
          created_by?: string | null
          device_unit_id: string
          direction: string
          gross_sale_amount?: number | null
          id?: string
          imei_snapshot: string
          listed_price: number
          model_snapshot: string
          paid_at?: string | null
          paid_by?: string | null
          partner_share?: number | null
          payout_method?: string | null
          reported_at?: string | null
          reported_by?: string | null
          returned_at?: string | null
          returned_by?: string | null
          sale_id?: string | null
          settled_at?: string | null
          settled_by?: string | null
          sold_at?: string | null
          status: string
        }
        Update: {
          counterparty_name?: string
          created_at?: string
          created_by?: string | null
          device_unit_id?: string
          direction?: string
          gross_sale_amount?: number | null
          id?: string
          imei_snapshot?: string
          listed_price?: number
          model_snapshot?: string
          paid_at?: string | null
          paid_by?: string | null
          partner_share?: number | null
          payout_method?: string | null
          reported_at?: string | null
          reported_by?: string | null
          returned_at?: string | null
          returned_by?: string | null
          sale_id?: string | null
          settled_at?: string | null
          settled_by?: string | null
          sold_at?: string | null
          status?: string
        }
        Relationships: []
      }
      day_closings: {
        Row: {
          closed_at: string
          closed_by: string | null
          closing_date: string
          counted_cash: number
          created_at: string
          id: string
          note: string | null
        }
        Insert: {
          closed_at?: string
          closed_by?: string | null
          closing_date: string
          counted_cash: number
          created_at?: string
          id?: string
          note?: string | null
        }
        Update: {
          closed_at?: string
          closed_by?: string | null
          closing_date?: string
          counted_cash?: number
          created_at?: string
          id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "day_closings_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      device_units: {
        Row: {
          acquisition: string
          commission: number | null
          consigned_to: string | null
          consignor_name: string | null
          cost: number | null
          created_at: string
          financed_at: string | null
          id: string
          imei: string
          is_imported: boolean
          list_price: number
          model_name: string
          sale_price: number | null
          sf_order_id: string | null
          sf_paid_full_at: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          acquisition: string
          commission?: number | null
          consigned_to?: string | null
          consignor_name?: string | null
          cost?: number | null
          created_at?: string
          financed_at?: string | null
          id?: string
          imei: string
          is_imported?: boolean
          list_price: number
          model_name: string
          sale_price?: number | null
          sf_order_id?: string | null
          sf_paid_full_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          acquisition?: string
          commission?: number | null
          consigned_to?: string | null
          consignor_name?: string | null
          cost?: number | null
          created_at?: string
          financed_at?: string | null
          id?: string
          imei?: string
          is_imported?: boolean
          list_price?: number
          model_name?: string
          sale_price?: number | null
          sf_order_id?: string | null
          sf_paid_full_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "device_units_sf_order_id_fkey"
            columns: ["sf_order_id"]
            isOneToOne: false
            referencedRelation: "sf_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_units_sf_order_id_fkey"
            columns: ["sf_order_id"]
            isOneToOne: false
            referencedRelation: "v_sf_due"
            referencedColumns: ["sf_order_id"]
          },
        ]
      }
      display_settings: {
        Row: {
          gold_bar_buy: string
          gold_bar_mode: string
          gold_bar_sell: string
          gold_buy: string
          gold_sell: string
          id: number
          poll_seconds: number
          promo_images: string[]
          slide_seconds: number
          updated_at: string
        }
        Insert: {
          gold_bar_buy?: string
          gold_bar_mode?: string
          gold_bar_sell?: string
          gold_buy?: string
          gold_sell?: string
          id?: number
          poll_seconds?: number
          promo_images?: string[]
          slide_seconds?: number
          updated_at?: string
        }
        Update: {
          gold_bar_buy?: string
          gold_bar_mode?: string
          gold_bar_sell?: string
          gold_buy?: string
          gold_sell?: string
          id?: number
          poll_seconds?: number
          promo_images?: string[]
          slide_seconds?: number
          updated_at?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          category: string | null
          created_at: string
          created_by: string | null
          id: string
          is_imported: boolean
          name: string
          paid_from: string | null
          spent_at: string
        }
        Insert: {
          amount: number
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_imported?: boolean
          name: string
          paid_from?: string | null
          spent_at?: string
        }
        Update: {
          amount?: number
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_imported?: boolean
          name?: string
          paid_from?: string | null
          spent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          carrier_id: string | null
          category_id: string | null
          cost: number
          created_at: string
          id: string
          is_active: boolean
          is_imported: boolean
          name: string
          price: number
          qty: number
          sku: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          carrier_id?: string | null
          category_id?: string | null
          cost?: number
          created_at?: string
          id?: string
          is_active?: boolean
          is_imported?: boolean
          name: string
          price?: number
          qty?: number
          sku?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          carrier_id?: string | null
          category_id?: string | null
          cost?: number
          created_at?: string
          id?: string
          is_active?: boolean
          is_imported?: boolean
          name?: string
          price?: number
          qty?: number
          sku?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "topup_carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          role: string
        }
        Insert: {
          created_at?: string
          display_name: string
          id: string
          role: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          role?: string
        }
        Relationships: []
      }
      repair_jobs: {
        Row: {
          closed_at: string | null
          created_at: string
          created_by: string | null
          customer_name: string
          customer_phone: string | null
          device_desc: string
          id: string
          note: string | null
          part_cost: number | null
          part_paid_at: string | null
          part_paid_from: string | null
          quoted_price: number | null
          received_at: string
          sale_id: string | null
          status: string
          symptom: string | null
          updated_at: string
        }
        Insert: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_name: string
          customer_phone?: string | null
          device_desc: string
          id?: string
          note?: string | null
          part_cost?: number | null
          part_paid_at?: string | null
          part_paid_from?: string | null
          quoted_price?: number | null
          received_at?: string
          sale_id?: string | null
          status?: string
          symptom?: string | null
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_name?: string
          customer_phone?: string | null
          device_desc?: string
          id?: string
          note?: string | null
          part_cost?: number | null
          part_paid_at?: string | null
          part_paid_from?: string | null
          quoted_price?: number | null
          received_at?: string
          sale_id?: string | null
          status?: string
          symptom?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "repair_jobs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_jobs_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_jobs_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_close_day_bills"
            referencedColumns: ["sale_id"]
          },
          {
            foreignKeyName: "repair_jobs_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_sale_profit"
            referencedColumns: ["sale_id"]
          },
        ]
      }
      sale_items: {
        Row: {
          device_unit_id: string | null
          id: string
          item_discount: number
          item_discount_reason: string | null
          kind: string
          name_snapshot: string
          product_id: string | null
          qty: number
          sale_id: string
          topup_carrier_id: string | null
          wallet_applied_at: string | null
          unit_cost: number
          unit_price: number
        }
        Insert: {
          device_unit_id?: string | null
          id?: string
          item_discount?: number
          item_discount_reason?: string | null
          kind: string
          name_snapshot: string
          product_id?: string | null
          qty?: number
          sale_id: string
          topup_carrier_id?: string | null
          wallet_applied_at?: string | null
          unit_cost?: number
          unit_price: number
        }
        Update: {
          device_unit_id?: string | null
          id?: string
          item_discount?: number
          item_discount_reason?: string | null
          kind?: string
          name_snapshot?: string
          product_id?: string | null
          qty?: number
          sale_id?: string
          topup_carrier_id?: string | null
          wallet_applied_at?: string | null
          unit_cost?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_device_unit_id_fkey"
            columns: ["device_unit_id"]
            isOneToOne: false
            referencedRelation: "device_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_device_unit_id_fkey"
            columns: ["device_unit_id"]
            isOneToOne: false
            referencedRelation: "v_sf_pending"
            referencedColumns: ["device_unit_id"]
          },
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_pos_top_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_close_day_bills"
            referencedColumns: ["sale_id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_sale_profit"
            referencedColumns: ["sale_id"]
          },
          {
            foreignKeyName: "sale_items_topup_carrier_id_fkey"
            columns: ["topup_carrier_id"]
            isOneToOne: false
            referencedRelation: "topup_carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_topup_carrier_id_fkey"
            columns: ["topup_carrier_id"]
            isOneToOne: false
            referencedRelation: "v_pos_topup_carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_topup_carrier_id_fkey"
            columns: ["topup_carrier_id"]
            isOneToOne: false
            referencedRelation: "v_topup_wallet_balance"
            referencedColumns: ["carrier_id"]
          },
        ]
      }
      sales: {
        Row: {
          bill_discount: number
          bill_no: number
          bill_discount_reason: string | null
          client_uuid: string | null
          created_at: string
          created_by: string | null
          id: string
          is_imported: boolean
          note: string | null
          payment_method: string
          receiving_account: string | null
          sold_at: string
        }
        Insert: {
          bill_discount?: number
          bill_no?: number
          bill_discount_reason?: string | null
          client_uuid?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_imported?: boolean
          note?: string | null
          payment_method: string
          receiving_account?: string | null
          sold_at?: string
        }
        Update: {
          bill_discount?: number
          bill_no?: number
          bill_discount_reason?: string | null
          client_uuid?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_imported?: boolean
          note?: string | null
          payment_method?: string
          receiving_account?: string | null
          sold_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sf_commission_receipts: {
        Row: {
          amount: number
          device_unit_id: string
          id: string
          received_on: string
          recorded_at: string
          recorded_by: string | null
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          amount: number
          device_unit_id: string
          id?: string
          received_on: string
          recorded_at?: string
          recorded_by?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount?: number
          device_unit_id?: string
          id?: string
          received_on?: string
          recorded_at?: string
          recorded_by?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sf_commission_receipts_device_unit_id_fkey"
            columns: ["device_unit_id"]
            isOneToOne: false
            referencedRelation: "device_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sf_commission_receipts_device_unit_id_fkey"
            columns: ["device_unit_id"]
            isOneToOne: false
            referencedRelation: "v_sf_pending"
            referencedColumns: ["device_unit_id"]
          },
          {
            foreignKeyName: "sf_commission_receipts_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sf_commission_receipts_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sf_orders: {
        Row: {
          created_at: string
          due_date: string | null
          id: string
          note: string | null
          order_no: string
          ordered_at: string
        }
        Insert: {
          created_at?: string
          due_date?: string | null
          id?: string
          note?: string | null
          order_no: string
          ordered_at: string
        }
        Update: {
          created_at?: string
          due_date?: string | null
          id?: string
          note?: string | null
          order_no?: string
          ordered_at?: string
        }
        Relationships: []
      }
      shop_income: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          name: string
          received_at: string
          received_to: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          received_at?: string
          received_to?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          received_at?: string
          received_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shop_income_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_bill_lines: {
        Row: {
          bill_id: string
          cost_after: number | null
          cost_before: number | null
          device_unit_id: string | null
          id: string
          imei: string | null
          kind: string
          name: string
          position: number
          product_id: string | null
          qty: number
          qty_after: number | null
          qty_before: number | null
          unit_cost: number
          unit_price: number
        }
        Insert: {
          bill_id: string
          cost_after?: number | null
          cost_before?: number | null
          device_unit_id?: string | null
          id?: string
          imei?: string | null
          kind: string
          name: string
          position: number
          product_id?: string | null
          qty: number
          qty_after?: number | null
          qty_before?: number | null
          unit_cost: number
          unit_price: number
        }
        Update: {
          bill_id?: string
          cost_after?: number | null
          cost_before?: number | null
          device_unit_id?: string | null
          id?: string
          imei?: string | null
          kind?: string
          name?: string
          position?: number
          product_id?: string | null
          qty?: number
          qty_after?: number | null
          qty_before?: number | null
          unit_cost?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_bill_lines_bill_id_fkey"
            columns: [
              "bill_id"
            ]
            isOneToOne: false
            referencedRelation: "purchase_bills"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_bill_id_fkey"
            columns: [
              "bill_id"
            ]
            isOneToOne: false
            referencedRelation: "v_purchase_bills"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_device_unit_id_fkey"
            columns: [
              "device_unit_id"
            ]
            isOneToOne: false
            referencedRelation: "device_units"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_device_unit_id_fkey"
            columns: [
              "device_unit_id"
            ]
            isOneToOne: false
            referencedRelation: "v_sf_order_devices"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_device_unit_id_fkey"
            columns: [
              "device_unit_id"
            ]
            isOneToOne: false
            referencedRelation: "v_sf_pending"
            referencedColumns: [
              "device_unit_id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_product_id_fkey"
            columns: [
              "product_id"
            ]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_product_id_fkey"
            columns: [
              "product_id"
            ]
            isOneToOne: false
            referencedRelation: "v_pos_top_products"
            referencedColumns: [
              "id"
            ]
          }
        ]
      }
      purchase_bills: {
        Row: {
          bill_date: string
          bill_no: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          client_id: string
          created_at: string
          created_by: string | null
          discount: number
          due_date: string | null
          id: string
          note: string | null
          shipping: number
          supplier_id: string
          total: number
        }
        Insert: {
          bill_date: string
          bill_no?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          client_id: string
          created_at?: string
          created_by?: string | null
          discount?: number
          due_date?: string | null
          id?: string
          note?: string | null
          shipping?: number
          supplier_id: string
          total: number
        }
        Update: {
          bill_date?: string
          bill_no?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          discount?: number
          due_date?: string | null
          id?: string
          note?: string | null
          shipping?: number
          supplier_id?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_bills_cancelled_by_fkey"
            columns: [
              "cancelled_by"
            ]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bills_created_by_fkey"
            columns: [
              "created_by"
            ]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bills_supplier_id_fkey"
            columns: [
              "supplier_id"
            ]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bills_supplier_id_fkey"
            columns: [
              "supplier_id"
            ]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: [
              "id"
            ]
          }
        ]
      }
      supplier_entries: {
        Row: {
          amount: number
          bill_id: string | null
          bill_line_id: string | null
          client_id: string
          created_at: string
          created_by: string | null
          entry_date: string
          id: string
          item: string | null
          kind: string
          method: string | null
          note: string | null
          qty: number | null
          reference: string | null
          supplier_id: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          amount: number
          bill_id?: string | null
          bill_line_id?: string | null
          client_id: string
          created_at?: string
          created_by?: string | null
          entry_date: string
          id?: string
          item?: string | null
          kind: string
          method?: string | null
          note?: string | null
          qty?: number | null
          reference?: string | null
          supplier_id: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount?: number
          bill_id?: string | null
          bill_line_id?: string | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          entry_date?: string
          id?: string
          item?: string | null
          kind?: string
          method?: string | null
          note?: string | null
          qty?: number | null
          reference?: string | null
          supplier_id?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_entries_bill_id_fkey"
            columns: [
              "bill_id"
            ]
            isOneToOne: false
            referencedRelation: "purchase_bills"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "supplier_entries_bill_id_fkey"
            columns: [
              "bill_id"
            ]
            isOneToOne: false
            referencedRelation: "v_purchase_bills"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "supplier_entries_bill_line_id_fkey"
            columns: [
              "bill_line_id"
            ]
            isOneToOne: false
            referencedRelation: "purchase_bill_lines"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "supplier_entries_bill_line_id_fkey"
            columns: [
              "bill_line_id"
            ]
            isOneToOne: false
            referencedRelation: "v_purchase_bill_lines"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "supplier_entries_bill_line_id_fkey"
            columns: [
              "bill_line_id"
            ]
            isOneToOne: false
            referencedRelation: "v_supplier_returnable"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "supplier_entries_created_by_fkey"
            columns: [
              "created_by"
            ]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "supplier_entries_supplier_id_fkey"
            columns: [
              "supplier_id"
            ]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "supplier_entries_supplier_id_fkey"
            columns: [
              "supplier_id"
            ]
            isOneToOne: false
            referencedRelation: "v_supplier_summary"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "supplier_entries_supplier_id_fkey"
            columns: [
              "supplier_id"
            ]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "supplier_entries_voided_by_fkey"
            columns: [
              "voided_by"
            ]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: [
              "id"
            ]
          }
        ]
      }
      suppliers: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          phone: string | null
          type: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          phone?: string | null
          type?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          phone?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_created_by_fkey"
            columns: [
              "created_by"
            ]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: [
              "id"
            ]
          }
        ]
      }
      topup_carriers: {
        Row: {
          commission_rate: number
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          commission_rate?: number
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          commission_rate?: number
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      topup_wallet_entries: {
        Row: {
          amount: number
          carrier_id: string
          created_at: string
          id: string
          note: string | null
          occurred_at: string
        }
        Insert: {
          amount: number
          carrier_id: string
          created_at?: string
          id?: string
          note?: string | null
          occurred_at?: string
        }
        Update: {
          amount?: number
          carrier_id?: string
          created_at?: string
          id?: string
          note?: string | null
          occurred_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "topup_wallet_entries_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "topup_carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "topup_wallet_entries_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "v_pos_topup_carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "topup_wallet_entries_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "v_topup_wallet_balance"
            referencedColumns: ["carrier_id"]
          },
        ]
      }
      topup_wallet_openings: {
        Row: {
          amount: number
          carrier_id: string
          created_by: string | null
          opened_at: string
        }
        Insert: {
          amount: number
          carrier_id: string
          created_by?: string | null
          opened_at?: string
        }
        Update: {
          amount?: number
          carrier_id?: string
          created_by?: string | null
          opened_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      v_close_day_parts: {
        Row: {
          amount: number | null
          day: string | null
          id: string | null
          job_label: string | null
        }
        Relationships: []
      }
      v_close_day_consignment_payouts: {
        Row: {
          amount: number | null
          day: string | null
          id: string | null
          paid_from: string | null
        }
        Relationships: []
      }
      v_close_day_bills: {
        Row: {
          bill_total: number | null
          day: string | null
          item_count: number | null
          payment_method: string | null
          sale_id: string | null
          sold_at: string | null
        }
        Relationships: []
      }
      v_close_day_expenses: {
        Row: {
          amount: number | null
          created_by: string | null
          day: string | null
          id: string | null
          name: string | null
          paid_from: string | null
        }
        Insert: {
          amount?: number | null
          created_by?: string | null
          day?: string | null
          id?: string | null
          name?: string | null
          paid_from?: string | null
        }
        Update: {
          amount?: number | null
          created_by?: string | null
          day?: string | null
          id?: string | null
          name?: string | null
          paid_from?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_close_day_income: {
        Row: {
          amount: number | null
          created_by: string | null
          day: string | null
          id: string | null
          name: string | null
          received_to: string | null
        }
        Insert: {
          amount?: number | null
          created_by?: string | null
          day?: string | null
          id?: string | null
          name?: string | null
          received_to?: string | null
        }
        Update: {
          amount?: number | null
          created_by?: string | null
          day?: string | null
          id?: string | null
          name?: string | null
          received_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shop_income_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_close_day_items: {
        Row: {
          day: string | null
          kind: string | null
          name_snapshot: string | null
          qty: number | null
          revenue: number | null
        }
        Relationships: []
      }
      v_close_day_sf: {
        Row: {
          day: string | null
          imei: string | null
          model_name: string | null
        }
        Insert: {
          day?: never
          imei?: string | null
          model_name?: string | null
        }
        Update: {
          day?: never
          imei?: string | null
          model_name?: string | null
        }
        Relationships: []
      }
      v_daily_report: {
        Row: {
          day: string | null
          expense: number | null
          net_profit: number | null
          repair_profit: number | null
          repair_revenue: number | null
          sale_profit: number | null
          sale_revenue: number | null
          sf_commission: number | null
        }
        Relationships: []
      }
      v_monthly_report: {
        Row: {
          expense: number | null
          month: string | null
          net_profit: number | null
          repair_profit: number | null
          repair_revenue: number | null
          sale_profit: number | null
          sale_revenue: number | null
          sf_commission: number | null
        }
        Relationships: []
      }
      v_pos_catalog: {
        Row: {
          acquisition: string | null
          category_name: string | null
          code: string | null
          id: string | null
          kind: string | null
          name: string | null
          price: number | null
          qty: number | null
        }
        Relationships: []
      }
      v_pos_consignments: {
        Row: {
          acquisition: string | null
          counterparty_name: string | null
          created_at: string | null
          device_status: string | null
          device_unit_id: string | null
          direction: string | null
          gross_sale_amount: number | null
          id: string | null
          imei: string | null
          listed_price: number | null
          model_name: string | null
          paid_at: string | null
          partner_share: number | null
          payout_method: string | null
          receivable_amount: number | null
          reported_at: string | null
          returned_at: string | null
          sale_id: string | null
          settled_at: string | null
          sold_at: string | null
          status: string | null
        }
        Relationships: []
      }
      v_pos_repairs: {
        Row: {
          closed_at: string | null
          customer_name: string | null
          customer_phone: string | null
          device_desc: string | null
          id: string | null
          note: string | null
          part_paid_at: string | null
          quoted_price: number | null
          received_at: string | null
          sale_id: string | null
          status: string | null
          symptom: string | null
        }
        Insert: {
          closed_at?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          device_desc?: string | null
          id?: string | null
          note?: string | null
          part_paid_at?: string | null
          quoted_price?: number | null
          received_at?: string | null
          sale_id?: string | null
          status?: string | null
          symptom?: string | null
        }
        Update: {
          closed_at?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          device_desc?: string | null
          id?: string | null
          note?: string | null
          part_paid_at?: string | null
          quoted_price?: number | null
          received_at?: string | null
          sale_id?: string | null
          status?: string | null
          symptom?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "repair_jobs_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_jobs_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_close_day_bills"
            referencedColumns: ["sale_id"]
          },
          {
            foreignKeyName: "repair_jobs_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_sale_profit"
            referencedColumns: ["sale_id"]
          },
        ]
      }
      v_pos_stock: {
        Row: {
          acquisition: string | null
          carrier_id: string | null
          category_name: string | null
          code: string | null
          cost: number | null
          id: string | null
          kind: string | null
          name: string | null
          price: number | null
          qty: number | null
          sf_order_id: string | null
          status: string | null
        }
        Relationships: []
      }
      v_pos_top_products: {
        Row: {
          category_name: string | null
          code: string | null
          id: string | null
          kind: string | null
          name: string | null
          price: number | null
          qty: number | null
        }
        Relationships: []
      }
      v_pos_topup_carriers: {
        Row: {
          id: string | null
          name: string | null
        }
        Insert: {
          id?: string | null
          name?: string | null
        }
        Update: {
          id?: string | null
          name?: string | null
        }
        Relationships: []
      }
      v_pos_topup_history: {
        Row: {
          amount: number | null
          carrier_name: string | null
          cashier_name: string | null
          commission: number | null
          is_imported: boolean | null
          sale_id: string | null
          sale_item_id: string | null
          sold_at: string | null
        }
        Relationships: []
      }
      v_pos_topup_wallet_balance: {
        Row: {
          balance: number | null
          carrier_id: string | null
          commission_today: number | null
          is_initialized: boolean | null
          name: string | null
        }
        Relationships: []
      }
      v_purchase_bill_lines: {
        Row: {
          bill_date: string
          bill_id: string
          bill_no: string | null
          device_unit_id: string | null
          id: string
          imei: string | null
          is_locked: boolean | null
          kind: string
          name: string | null
          position: number
          product_id: string | null
          qty: number
          sell_price: number | null
          sku: string | null
          supplier_name: string
          unit_cost: number
          unit_price: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_bill_lines_bill_id_fkey"
            columns: [
              "bill_id"
            ]
            isOneToOne: false
            referencedRelation: "purchase_bills"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_bill_id_fkey"
            columns: [
              "bill_id"
            ]
            isOneToOne: false
            referencedRelation: "v_purchase_bills"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_device_unit_id_fkey"
            columns: [
              "device_unit_id"
            ]
            isOneToOne: false
            referencedRelation: "device_units"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_device_unit_id_fkey"
            columns: [
              "device_unit_id"
            ]
            isOneToOne: false
            referencedRelation: "v_sf_order_devices"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_device_unit_id_fkey"
            columns: [
              "device_unit_id"
            ]
            isOneToOne: false
            referencedRelation: "v_sf_pending"
            referencedColumns: [
              "device_unit_id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_product_id_fkey"
            columns: [
              "product_id"
            ]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_product_id_fkey"
            columns: [
              "product_id"
            ]
            isOneToOne: false
            referencedRelation: "v_pos_top_products"
            referencedColumns: [
              "id"
            ]
          }
        ]
      }
      v_purchase_bills: {
        Row: {
          bill_date: string
          bill_no: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          created_at: string
          created_by_name: string | null
          device_count: number | null
          discount: number
          due_date: string | null
          id: string
          note: string | null
          product_qty: number | null
          search_text: string | null
          shipping: number
          supplier_id: string
          supplier_name: string
          total: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_bills_supplier_id_fkey"
            columns: [
              "supplier_id"
            ]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bills_supplier_id_fkey"
            columns: [
              "supplier_id"
            ]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: [
              "id"
            ]
          }
        ]
      }
      v_report_entries: {
        Row: {
          day: string | null
          detail: string | null
          expense: number | null
          kind: string | null
          label: string | null
          occurred_at: string | null
          ref_id: string | null
          repair_profit: number | null
          repair_revenue: number | null
          sale_profit: number | null
          sale_revenue: number | null
          sf_commission: number | null
        }
        Relationships: []
      }
      v_sale_profit: {
        Row: {
          bill_discount: number | null
          gross: number | null
          is_imported: boolean | null
          item_discount: number | null
          net_revenue: number | null
          payment_method: string | null
          profit: number | null
          receiving_account: string | null
          sale_id: string | null
          sold_at: string | null
          total_cost: number | null
        }
        Relationships: []
      }
      v_sf_dealer_invoices: {
        Row: {
          applied: number | null
          days_overdue: number | null
          due_date: string | null
          open_amount: number | null
          order_no: string | null
          ordered_at: string | null
          sf_order_id: string | null
          total: number | null
        }
        Relationships: []
      }
      v_sf_dealer_ledger: {
        Row: {
          balance: number | null
          created_at: string | null
          debt_change: number | null
          device_unit_id: string | null
          doc_no: string | null
          due_date: string | null
          entry_date: string | null
          id: string | null
          kind: string | null
          method: string | null
          note: string | null
          reference: string | null
          void_reason: string | null
          voided_at: string | null
        }
        Relationships: []
      }
      v_sf_dealer_summary: {
        Row: {
          balance: number | null
          balance_open_invoices: number | null
          max_days_overdue: number | null
          open_invoices: number | null
          overdue_amount: number | null
        }
        Relationships: []
      }
      v_sf_due: {
        Row: {
          amount_due: number | null
          days_overdue: number | null
          device_count: number | null
          due_date: string | null
          financed_count: number | null
          note: string | null
          order_no: string | null
          ordered_at: string | null
          sf_order_id: string | null
          unfinanced_count: number | null
        }
        Relationships: []
      }
      v_sf_order_devices: {
        Row: {
          id: string | null
          imei: string | null
          list_price: number | null
          model_name: string | null
          sale_price: number | null
          sf_order_id: string | null
          status: string | null
        }
        Relationships: []
      }
      v_sf_pending: {
        Row: {
          device_unit_id: string | null
          financed_at: string | null
          imei: string | null
          model_name: string | null
        }
        Insert: {
          device_unit_id?: string | null
          financed_at?: string | null
          imei?: string | null
          model_name?: string | null
        }
        Update: {
          device_unit_id?: string | null
          financed_at?: string | null
          imei?: string | null
          model_name?: string | null
        }
        Relationships: []
      }
      v_sf_receipts: {
        Row: {
          amount: number | null
          device_unit_id: string | null
          id: string | null
          imei: string | null
          model_name: string | null
          received_on: string | null
          recorded_at: string | null
          recorded_by: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sf_commission_receipts_device_unit_id_fkey"
            columns: ["device_unit_id"]
            isOneToOne: false
            referencedRelation: "device_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sf_commission_receipts_device_unit_id_fkey"
            columns: ["device_unit_id"]
            isOneToOne: false
            referencedRelation: "v_sf_pending"
            referencedColumns: ["device_unit_id"]
          },
          {
            foreignKeyName: "sf_commission_receipts_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_supplier_debts: {
        Row: {
          bill_id: string | null
          bill_no: string | null
          days_overdue: number | null
          debt_date: string | null
          due_date: string | null
          id: string | null
          kind: string | null
          open_amount: number | null
          settled_amount: number | null
          supplier_id: string | null
          total: number | null
        }
        Relationships: [
        ]
      }
      v_supplier_ledger: {
        Row: {
          balance: number | null
          bill_no: string | null
          created_at: string | null
          debt_change: number | null
          entry_date: string | null
          id: string | null
          item: string | null
          kind: string | null
          method: string | null
          note: string | null
          qty: number | null
          reference: string | null
          supplier_id: string | null
          void_reason: string | null
          voided_at: string | null
        }
        Relationships: [
        ]
      }
      v_supplier_returnable: {
        Row: {
          bill_date: string
          bill_id: string
          bill_no: string | null
          id: string
          imei: string | null
          kind: string
          name: string
          position: number
          qty_left: number | null
          supplier_id: string
          unit_cost: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_bill_lines_bill_id_fkey"
            columns: [
              "bill_id"
            ]
            isOneToOne: false
            referencedRelation: "purchase_bills"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bill_lines_bill_id_fkey"
            columns: [
              "bill_id"
            ]
            isOneToOne: false
            referencedRelation: "v_purchase_bills"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bills_supplier_id_fkey"
            columns: [
              "supplier_id"
            ]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bills_supplier_id_fkey"
            columns: [
              "supplier_id"
            ]
            isOneToOne: false
            referencedRelation: "v_supplier_summary"
            referencedColumns: [
              "id"
            ]
          },
          {
            foreignKeyName: "purchase_bills_supplier_id_fkey"
            columns: [
              "supplier_id"
            ]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: [
              "id"
            ]
          }
        ]
      }
      v_supplier_summary: {
        Row: {
          balance: number
          has_opening: boolean
          id: string
          name: string
          next_due_date: string | null
          overdue_amount: number
          phone: string | null
          type: string
        }
        Relationships: [
        ]
      }
      v_suppliers: {
        Row: {
          id: string
          name: string
          phone: string | null
          type: string
        }
        Insert: {
          id?: string | null
          name?: string | null
          phone?: never
          type?: string | null
        }
        Update: {
          id?: string | null
          name?: string | null
          phone?: never
          type?: string | null
        }
        Relationships: [
        ]
      }
      v_topup_wallet_balance: {
        Row: {
          balance: number | null
          carrier_id: string | null
          commission_rate: number | null
          name: string | null
          opened_at: string | null
          opening_amount: number | null
          spent: number | null
          topped_up: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      rpc_cash_status: { Args: Record<PropertyKey, never>; Returns: Json }
      rpc_cash_meta: { Args: Record<PropertyKey, never>; Returns: Json }
      rpc_cash_pending_days: { Args: { p_version: number | null; p_after: Json | null; p_limit: number }; Returns: Json }
      rpc_cash_handover: { Args: { p_handover_id: string }; Returns: Json }
      rpc_cash_operation_snapshot: { Args: { p_operation_id: string }; Returns: Json }
      rpc_cash_closing: { Args: { p_date: string }; Returns: Json }
      rpc_cash_execute: { Args: { p_operation_id: string; p_epoch: string | null; p_action: string; p_payload: Json }; Returns: Json }
      rpc_cash_pos_ack: { Args: { p_epoch: string; p_device: string; p_device_token: string; p_version: number }; Returns: undefined }
      rpc_cash_pos_resume: { Args: { p_epoch: string; p_device: string; p_device_token: string }; Returns: undefined }
      rpc_cash_reminder_claim: { Args: { p_now: string }; Returns: Json }
      rpc_cash_reminder_finish: { Args: { p_id: string; p_sent: boolean }; Returns: undefined }
      rpc_pos_tab_counts: { Args: Record<PropertyKey, never>; Returns: Json }
      rpc_report_summary: { Args: { p_from: string; p_to: string }; Returns: Json }
      rpc_close_day_summary: { Args: { p_date: string }; Returns: Json }
      rpc_ledger_totals: { Args: { p_from: string; p_to: string; p_search?: string | null }; Returns: Json }
      rpc_owner_attention: { Args: Record<PropertyKey, never>; Returns: Json }
      rpc_export_backup: { Args: Record<PropertyKey, never>; Returns: Json }
      rpc_update_repair_details: {
        Args: {
          p_job_id: string
          p_quoted_price?: number | null
          p_symptom?: string | null
          p_customer_phone?: string | null
        }
        Returns: undefined
      }
      pos_is_member: { Args: never; Returns: boolean }
      pos_is_owner: { Args: never; Returns: boolean }
      rpc_open_topup_wallet: { Args: { p_carrier_id: string; p_amount: number }; Returns: undefined }
      rpc_add_shop_expense: {
        Args: { p_amount: number; p_name: string; p_paid_from: string }
        Returns: string
      }
      rpc_add_shop_income: {
        Args: { p_amount: number; p_name: string; p_received_to: string }
        Returns: string
      }
      rpc_close_day: {
        Args: { p_counted_cash: number; p_note: string }
        Returns: string
      }
      rpc_close_day_digest: { Args: { p_date: string }; Returns: Json }
      rpc_close_repair_job: {
        Args: { p_job_id: string; p_sale_payload: Json }
        Returns: string
      }
      rpc_consignment_open_out: {
        Args: { p_device_id: string; p_counterparty: string; p_listed_price: number }
        Returns: string
      }
      rpc_consignment_open_in: {
        Args: { p_imei: string; p_model_name: string; p_counterparty: string; p_listed_price: number }
        Returns: string
      }
      rpc_consignment_return: { Args: { p_id: string }; Returns: undefined }
      rpc_consignment_report_out: {
        Args: { p_id: string; p_sale_price: number; p_partner_share: number }
        Returns: undefined
      }
      rpc_consignment_settle_out: {
        Args: { p_id: string; p_payment_method: string; p_receiving_account: string | null }
        Returns: string
      }
      rpc_consignment_sell_in: {
        Args: { p_id: string; p_sale_price: number; p_partner_share: number; p_payment_method: string; p_receiving_account: string | null }
        Returns: string
      }
      rpc_consignment_pay_in: {
        Args: { p_id: string; p_payment_method: string }
        Returns: undefined
      }
      rpc_correct_sf_commission: {
        Args: {
          p_amount: number
          p_device_unit_id: string
          p_received_on: string
          p_void_reason: string
        }
        Returns: string
      }
      rpc_create_repair_job: { Args: { payload: Json }; Returns: string }
      rpc_create_sale: { Args: { payload: Json }; Returns: string }
      rpc_delete_sf_order: { Args: { p_id: string }; Returns: undefined }
      rpc_delete_shop_expense: { Args: { p_id: string }; Returns: undefined }
      rpc_delete_shop_income: { Args: { p_id: string }; Returns: undefined }
      rpc_finance_device: { Args: { p_device_id: string }; Returns: undefined }
      rpc_cancel_purchase_bill: {
        Args: {
          p_id: string
          p_reason: string
        }
        Returns: undefined
      }
      rpc_receive_purchase_bill: {
        Args: {
          payload: Json
        }
        Returns: string
      }
      rpc_supplier_record: {
        Args: {
          payload: Json
        }
        Returns: string
      }
      rpc_supplier_return: {
        Args: {
          payload: Json
        }
        Returns: string
      }
      rpc_supplier_void: {
        Args: {
          p_id: string
          p_reason: string
        }
        Returns: undefined
      }
      rpc_update_purchase_bill: {
        Args: {
          payload: Json
        }
        Returns: undefined
      }
      rpc_receive_sf_order: { Args: { payload: Json }; Returns: string }
      rpc_record_sf_commission: {
        Args: {
          p_amount: number
          p_device_unit_id: string
          p_received_on: string
        }
        Returns: string
      }
      rpc_set_part_cost: {
        Args: { p_cost: number; p_job_id: string; p_paid_from: string }
        Returns: undefined
      }
      rpc_set_sf_order_due_date: {
        Args: { p_due_date: string; p_order_id: string }
        Returns: undefined
      }
      rpc_sf_dealer_record: {
        Args: {
          p_amount: number
          p_doc_no?: string
          p_entry_date: string
          p_kind: string
          p_note?: string
          p_reference?: string
        }
        Returns: string
      }
      rpc_sf_dealer_void: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      rpc_set_stock_cost: {
        Args: { p_cost: number; p_id: string; p_kind: string }
        Returns: undefined
      }
      rpc_set_repair_status: {
        Args: { p_job_id: string; p_status: string }
        Returns: undefined
      }
      rpc_update_supplier: {
        Args: {
          p_id: string
          p_name: string
          p_phone: string
        }
        Returns: undefined
      }
      rpc_update_sf_order: { Args: { payload: Json }; Returns: undefined }
      rpc_upsert_device: { Args: { payload: Json }; Returns: string }
      rpc_upsert_product: { Args: { payload: Json }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
