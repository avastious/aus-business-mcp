/** A cleaned-up ABN record, built from an AbnDetails or AcnDetails response. */
export interface AbnRecord {
  abn: string;
  abnFormatted: string;
  /** As the ABR gives it, e.g. "Active" or "Cancelled". */
  abnStatus: string;
  isActive: boolean;
  /** YYYY-MM-DD when the ABR gives a recognisable date; otherwise the ABR's text. */
  abnStatusEffectiveFrom: string | null;
  acn: string | null;
  entityName: string;
  entityTypeCode: string | null;
  entityTypeName: string | null;
  gstRegistered: boolean;
  /** Date GST registration took effect, or null when not registered for GST. */
  gstRegisteredFrom: string | null;
  /** "Registered for GST from YYYY-MM-DD" or "Not registered for GST". */
  gstStatus: string;
  state: string | null;
  postcode: string | null;
  addressDate: string | null;
  businessNames: string[];
}

export interface NameMatch {
  abn: string;
  abnFormatted: string;
  name: string;
  nameType: string | null;
  abnStatus: string | null;
  isCurrent: boolean | null;
  state: string | null;
  postcode: string | null;
  score: number | null;
}
