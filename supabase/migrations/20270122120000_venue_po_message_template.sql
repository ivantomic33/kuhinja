-- =============================================================================
-- Narudžbine: šablon poruke za dobavljača (Podešavanja → Restoran)
-- =============================================================================
-- * null = podrazumevani tekst. Placeholderi: {dobavljac} {broj} {lokal} {datum} {stavke}.
-- * Menja manager+ (postojeća politika venues_update_manager + column grant).

alter table public.venues
  add column if not exists po_message_template text
    constraint venues_po_message_template_length check (po_message_template is null or length(po_message_template) <= 2000);

grant update (po_message_template) on table public.venues to authenticated;
