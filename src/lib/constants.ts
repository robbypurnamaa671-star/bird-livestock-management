import type { BirdStatus, EventKind, HealthKind, HealthStatus, ItemCategory, Level, Repeat, Sex, StockKind, TaskKind, Unit } from './types'

export const APP_NAME = 'Bird Livestock Management'
export const STORAGE_PREFIX = 'bird-livestock'

export const TEXT_MAX = { name: 80, short: 200, long: 2000 }

type Opt<T extends string> = { value: T; label: string }

/**
 * Starter species. Incubation days are commonly cited typical values and stay editable:
 * real periods vary by breed, egg storage and incubator conditions. Temperature and
 * humidity are left empty on purpose: users enter them from their incubator manual or
 * species-specific guidance.
 */
export const PRESET_SPECIES: { key: string; name: string; incubationDays: number; notes: string }[] = [
  { key: 'chicken', name: 'Chicken', incubationDays: 21, notes: 'Typically about 21 days.' },
  { key: 'duck', name: 'Duck', incubationDays: 28, notes: 'Most breeds about 28 days; Muscovy about 35 days.' },
  { key: 'quail', name: 'Quail', incubationDays: 18, notes: 'Japanese quail typically 17–18 days; other quail species differ.' },
  { key: 'goose', name: 'Goose', incubationDays: 30, notes: 'Typically 28–35 days depending on breed.' },
  { key: 'turkey', name: 'Turkey', incubationDays: 28, notes: 'Typically about 28 days.' },
  { key: 'pigeon', name: 'Pigeon', incubationDays: 18, notes: 'Typically 17–19 days, usually incubated by the parents.' },
]

export const PRESET_BREEDS: Record<string, string[]> = {
  chicken: ['Kampung (native)', 'Layer (commercial)', 'Broiler (commercial)', 'Bangkok', 'Pelung', 'Leghorn', 'Rhode Island Red'],
  duck: ['Mojosari', 'Alabio', 'Peking', 'Muscovy (Entok)', 'Khaki Campbell'],
  quail: ['Japanese quail', 'Bobwhite'],
  goose: ['Chinese', 'Embden', 'Toulouse'],
  turkey: ['Broad Breasted White', 'Bronze'],
  pigeon: ['Homing (racing)', 'King', 'Local'],
}

export const PRESET_FEEDS = ['Starter feed', 'Grower feed', 'Layer feed', 'Broiler feed', 'Breeder feed', 'Grain', 'Corn', 'Rice bran', 'Commercial poultry feed']

export const DEFAULT_CHECKLIST = [
  'Refill drinking water',
  'Clean feeding containers',
  'Clean drinking containers',
  'Check enclosure cleanliness',
  'Observe bird behavior',
  'Check ventilation',
  'Inspect bird condition',
  'Collect eggs',
  'Clean breeding or incubation equipment',
]

export const SEXES: Opt<Sex>[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'unknown', label: 'Unknown' },
]

export const BIRD_STATUSES: (Opt<BirdStatus> & { tone: 'good' | 'warn' | 'danger' | 'accent' | 'muted' })[] = [
  { value: 'healthy', label: 'Healthy', tone: 'good' },
  { value: 'observation', label: 'Under observation', tone: 'warn' },
  { value: 'sick', label: 'Sick', tone: 'danger' },
  { value: 'breeding', label: 'Breeding', tone: 'accent' },
  { value: 'sold', label: 'Sold', tone: 'muted' },
  { value: 'deceased', label: 'Deceased', tone: 'muted' },
  { value: 'archived', label: 'Archived', tone: 'muted' },
]
/** Statuses that count as a live bird in the population. */
export const ACTIVE_STATUSES: BirdStatus[] = ['healthy', 'observation', 'sick', 'breeding']
export const isActiveBird = (s: BirdStatus) => ACTIVE_STATUSES.includes(s)
export const birdStatus = (s: BirdStatus) => BIRD_STATUSES.find((x) => x.value === s) ?? BIRD_STATUSES[0]

export const EVENT_LABELS: Record<EventKind, string> = {
  start: 'Starting population',
  hatched: 'Hatched',
  acquired: 'Acquired',
  transfer_in: 'Transferred in',
  transfer_out: 'Transferred out',
  sold: 'Sold',
  died: 'Died',
  culled: 'Culled / slaughtered',
  adjust: 'Count corrected',
  breeding: 'Breeding',
  retired: 'Retired from breeding',
  status: 'Status changed',
  weight: 'Weight recorded',
  joined: 'Joined group',
  left: 'Left group',
  note: 'Note',
  archived: 'Archived',
  restored: 'Restored',
}

export const GROUP_PURPOSES = ['Egg production', 'Meat (broilers)', 'Breeding', 'Growing / rearing', 'Show / hobby', 'Pets', 'Other']

export const UNITS: Opt<Unit>[] = [
  { value: 'g', label: 'g' },
  { value: 'kg', label: 'kg' },
  { value: 'ml', label: 'ml' },
  { value: 'L', label: 'L' },
  { value: 'pcs', label: 'pcs' },
  { value: 'sack', label: 'sack' },
  { value: 'pack', label: 'pack' },
  { value: 'dose', label: 'dose' },
]

export const TASK_KINDS: Opt<TaskKind>[] = [
  { value: 'feeding', label: 'Feeding' },
  { value: 'cleaning', label: 'Cleaning' },
  { value: 'vaccination', label: 'Vaccination' },
  { value: 'health', label: 'Health inspection' },
  { value: 'eggs', label: 'Egg collection' },
  { value: 'incubation', label: 'Incubation check' },
  { value: 'maintenance', label: 'Equipment maintenance' },
  { value: 'inventory', label: 'Inventory check' },
  { value: 'other', label: 'Other' },
]
export const taskKind = (k: TaskKind) => TASK_KINDS.find((x) => x.value === k)?.label ?? 'Other'

export const REPEATS: Opt<Repeat>[] = [
  { value: 'none', label: 'Does not repeat' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
]

export const HEALTH_KINDS: Opt<HealthKind>[] = [
  { value: 'observation', label: 'Observation' },
  { value: 'treatment', label: 'Treatment' },
  { value: 'vaccination', label: 'Vaccination' },
  { value: 'isolation', label: 'Isolation' },
]
export const healthKind = (k: HealthKind) => HEALTH_KINDS.find((x) => x.value === k)?.label ?? k

export const HEALTH_STATUSES: (Opt<HealthStatus> & { tone: 'good' | 'warn' | 'danger' | 'muted' | 'accent' })[] = [
  { value: 'ok', label: 'Looks normal', tone: 'good' },
  { value: 'watch', label: 'Watching', tone: 'warn' },
  { value: 'sick', label: 'Sick', tone: 'danger' },
  { value: 'recovering', label: 'Recovering', tone: 'accent' },
  { value: 'recovered', label: 'Recovered', tone: 'good' },
  { value: 'died', label: 'Died', tone: 'muted' },
]
export const healthStatus = (s: HealthStatus) => HEALTH_STATUSES.find((x) => x.value === s) ?? HEALTH_STATUSES[0]

export const SYMPTOMS = [
  'Loss of appetite',
  'Reduced activity',
  'Abnormal droppings',
  'Respiratory symptoms',
  'Visible injuries',
  'Unusual behavior',
  'Reduced egg production',
  'Ruffled feathers',
  'Weight loss',
  'Swelling',
  'Lameness',
  'Discharge from eyes or nostrils',
]

/** Symptoms that should prompt the "contact a veterinarian" notice. */
export const SERIOUS_SYMPTOMS = new Set(['Respiratory symptoms', 'Discharge from eyes or nostrils', 'Abnormal droppings'])

export const LEVELS: Opt<Level>[] = [
  { value: '', label: 'Not noted' },
  { value: 'normal', label: 'Normal' },
  { value: 'increased', label: 'Increased' },
  { value: 'reduced', label: 'Reduced' },
  { value: 'poor', label: 'Very low' },
  { value: 'none', label: 'None' },
]

export const ITEM_CATEGORIES: Opt<ItemCategory>[] = [
  { value: 'feed', label: 'Feed' },
  { value: 'supplement', label: 'Vitamins & supplements' },
  { value: 'cleaning', label: 'Cleaning supplies' },
  { value: 'incubation', label: 'Incubation equipment' },
  { value: 'feeding_eq', label: 'Feeding equipment' },
  { value: 'drinking_eq', label: 'Drinking equipment' },
  { value: 'vet', label: 'Veterinary supplies' },
  { value: 'packaging', label: 'Packaging materials' },
  { value: 'other', label: 'Other' },
]
export const itemCategory = (c: ItemCategory) => ITEM_CATEGORIES.find((x) => x.value === c)?.label ?? 'Other'

export const STOCK_KINDS: Record<StockKind, string> = {
  opening: 'Opening stock',
  purchase: 'Purchase',
  usage: 'Usage',
  feeding: 'Used for feeding',
  adjust: 'Stock correction',
}

export const EXPENSE_CATEGORIES = [
  'Feed', 'Bird purchases', 'Veterinary', 'Vaccination', 'Equipment', 'Electricity', 'Water',
  'Transportation', 'Labor', 'Packaging', 'Maintenance', 'Supplies', 'Other',
]
export const INCOME_CATEGORIES = ['Egg sales', 'Bird sales', 'Chick sales', 'Fertilized egg sales', 'Manure / byproducts', 'Other']

export const PAYMENT_METHODS = ['Cash', 'Bank transfer', 'E-wallet', 'Card', 'Credit / unpaid', 'Other']

export const CURRENCIES: { code: string; label: string; locale: string }[] = [
  { code: 'IDR', label: 'Indonesian Rupiah (Rp)', locale: 'id-ID' },
  { code: 'USD', label: 'US Dollar ($)', locale: 'en-US' },
  { code: 'EUR', label: 'Euro (€)', locale: 'de-DE' },
  { code: 'GBP', label: 'British Pound (£)', locale: 'en-GB' },
  { code: 'MYR', label: 'Malaysian Ringgit (RM)', locale: 'ms-MY' },
  { code: 'SGD', label: 'Singapore Dollar (S$)', locale: 'en-SG' },
  { code: 'PHP', label: 'Philippine Peso (₱)', locale: 'en-PH' },
  { code: 'THB', label: 'Thai Baht (฿)', locale: 'th-TH' },
  { code: 'VND', label: 'Vietnamese Dong (₫)', locale: 'vi-VN' },
  { code: 'INR', label: 'Indian Rupee (₹)', locale: 'en-IN' },
  { code: 'AUD', label: 'Australian Dollar (A$)', locale: 'en-AU' },
  { code: 'NGN', label: 'Nigerian Naira (₦)', locale: 'en-NG' },
]

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
