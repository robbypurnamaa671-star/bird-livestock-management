// Data model. Every record has a string id; dates are local calendar dates 'YYYY-MM-DD',
// date-times are local 'YYYY-MM-DDTHH:mm'. Counts that can be derived (group population,
// stock on hand, usable eggs, hatch rate) are always computed from records, never stored,
// so they cannot drift out of step with history.

export const COLLECTIONS = [
  'species', 'breeds', 'groups', 'birds', 'events',
  'feedTypes', 'feedings', 'schedules', 'scheduleDone', 'careLogs',
  'tasks', 'taskLogs', 'health',
  'breedingGroups', 'breedingRecords', 'eggs', 'batches', 'batchLogs',
  'items', 'stock', 'money',
] as const
export type Collection = (typeof COLLECTIONS)[number]

interface Base {
  id: string
  createdAt: string
  updatedAt: string
}

export interface Species extends Base {
  name: string
  /** Typical incubation length in days, editable. 0 = not set. */
  incubationDays: number
  /** Optional incubator settings the user takes from reliable species guidance. */
  incTempC: number | null
  incHumidity: number | null
  lockdownDay: number | null
  builtin: boolean
  notes: string
}

export interface Breed extends Base {
  speciesId: string
  name: string
}

export type Sex = 'male' | 'female' | 'unknown'
export type BirdStatus = 'healthy' | 'observation' | 'sick' | 'breeding' | 'sold' | 'deceased' | 'archived'
export type GroupStatus = 'active' | 'archived'

export interface Group extends Base {
  name: string
  speciesId: string
  breedId: string
  purpose: string
  location: string
  startDate: string
  status: GroupStatus
  notes: string
}

export interface Bird extends Base {
  tag: string
  name: string
  speciesId: string
  breedId: string
  sex: Sex
  hatchDate: string
  /** Free text estimate when the hatch date is unknown, e.g. "about 8 months". */
  ageEstimate: string
  acquiredOn: string
  acquiredFrom: string
  /** Grams. */
  weight: number | null
  color: string
  location: string
  price: number | null
  status: BirdStatus
  /** Group the bird belongs to (''= none). Kept on sold/deceased birds for history. */
  groupId: string
  motherId: string
  fatherId: string
  batchId: string
  photo: string
  notes: string
}

/**
 * Lifecycle and history events. For a group, the head count of birds that are not
 * registered individually is the sum of dMale/dFemale/dUnknown over its events.
 * Events on individual birds carry zero deltas: individual birds are counted by status.
 */
export type EventKind =
  | 'start' | 'hatched' | 'acquired' | 'transfer_in' | 'transfer_out' | 'sold' | 'died' | 'culled'
  | 'adjust' | 'breeding' | 'retired' | 'status' | 'weight' | 'joined' | 'left' | 'note' | 'archived' | 'restored'
export interface LifeEvent extends Base {
  date: string
  kind: EventKind
  birdId: string
  groupId: string
  /** The other group in a transfer. */
  otherGroupId: string
  dMale: number
  dFemale: number
  dUnknown: number
  /** For sales: total amount, and the income record it created. */
  amount: number | null
  moneyId: string
  detail: string
  notes: string
}

export type Unit = 'g' | 'kg' | 'ml' | 'L' | 'pcs' | 'sack' | 'dose' | 'pack'

export interface FeedType extends Base {
  name: string
  builtin: boolean
}

export type TargetKind = 'group' | 'bird' | 'none'

export interface Feeding extends Base {
  at: string
  target: TargetKind
  groupId: string
  birdId: string
  feedTypeId: string
  qty: number
  unit: Unit
  /** Estimated or actual amount eaten (same unit), when the user measures leftovers. */
  consumed: number | null
  consumedKind: 'estimated' | 'actual' | ''
  /** Linked inventory item; when set, a stock movement with feedingId = this id exists. */
  itemId: string
  scheduleId: string
  notes: string
}

export interface Schedule extends Base {
  title: string
  target: TargetKind
  groupId: string
  birdId: string
  feedTypeId: string
  qty: number | null
  unit: Unit
  itemId: string
  /** 'HH:mm' times, sorted. */
  times: string[]
  /** 0=Sun..6=Sat. All seven = every day. */
  days: number[]
  startDate: string
  active: boolean
  notes: string
}

/** One completed (or skipped) feeding slot of a schedule. id = `${scheduleId}|${date}|${time}`. */
export interface ScheduleDone {
  id: string
  scheduleId: string
  date: string
  time: string
  status: 'done' | 'skipped'
  feedingId: string
  at: string
}

/** Daily care checklist ticks. id = date. */
export interface CareLog {
  id: string
  date: string
  done: string[]
  updatedAt: string
}

export type TaskKind = 'feeding' | 'cleaning' | 'vaccination' | 'health' | 'eggs' | 'incubation' | 'maintenance' | 'inventory' | 'other'
export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly'

export interface Task extends Base {
  title: string
  kind: TaskKind
  /** Next due date. For a finished one-off task this stays as it was. */
  due: string
  time: string
  repeat: Repeat
  every: number
  groupId: string
  birdId: string
  notify: boolean
  done: boolean
  notes: string
  /** Set when the task was created from another record (e.g. a vaccination's next date). */
  sourceId: string
}

export interface TaskLog {
  id: string
  taskId: string
  /** The due date that was completed. */
  due: string
  doneAt: string
  status: 'done' | 'skipped'
}

export type HealthKind = 'observation' | 'treatment' | 'vaccination' | 'isolation'
export type HealthStatus = 'ok' | 'watch' | 'sick' | 'recovering' | 'recovered' | 'died'
export type Level = '' | 'normal' | 'reduced' | 'poor' | 'none' | 'increased'

export interface HealthRecord extends Base {
  kind: HealthKind
  date: string
  target: TargetKind
  groupId: string
  birdId: string
  /** How many birds of a group are affected (optional). */
  affected: number | null
  symptoms: string[]
  condition: string
  appetite: Level
  activity: Level
  /** Grams. */
  weight: number | null
  status: HealthStatus
  /** Where a named condition came from: own observation vs a veterinarian's diagnosis. */
  diagnosisBy: '' | 'own' | 'vet'
  diagnosis: string
  vetName: string
  product: string
  dosage: string
  duration: string
  responsible: string
  /** Next vaccination / follow-up date. */
  nextDate: string
  isolated: boolean
  isolationEnd: string
  resolved: boolean
  notes: string
}

export interface BreedingGroup extends Base {
  name: string
  speciesId: string
  breedId: string
  maleIds: string[]
  femaleIds: string[]
  /** Counts for birds that are not registered individually. */
  extraMales: number
  extraFemales: number
  groupId: string
  startDate: string
  endDate: string
  purpose: string
  active: boolean
  notes: string
}

export interface BreedingRecord extends Base {
  date: string
  breedingGroupId: string
  fatherId: string
  motherId: string
  pairing: string
  observations: string
  layFrom: string
  layTo: string
  result: string
  notes: string
}

/** One egg collection. Used for both production tracking and breeding egg collection. */
export interface EggRecord extends Base {
  date: string
  target: TargetKind | 'breeding'
  groupId: string
  birdId: string
  breedingGroupId: string
  total: number
  broken: number
  damaged: number
  rejected: number
  /** Eggs set aside for incubation (part of the usable eggs). */
  selected: number
  /** Laying females present that day, used for the production rate (optional). */
  layingFemales: number | null
  quality: string
  notes: string
}

export type BatchStatus = 'incubating' | 'hatched' | 'ended'

export interface Batch extends Base {
  name: string
  speciesId: string
  breedingGroupId: string
  startDate: string
  eggs: number
  incubationDays: number
  tempC: number | null
  humidity: number | null
  status: BatchStatus
  /** Eggs removed at candling as clear/infertile or not developing. */
  removed: number
  hatchDate: string
  hatched: number
  /** Group the hatchlings were added to, and the event that added them. */
  toGroupId: string
  eventId: string
  notes: string
}

export type BatchLogKind = 'reading' | 'turning' | 'candling' | 'note'
export interface BatchLog extends Base {
  batchId: string
  at: string
  kind: BatchLogKind
  tempC: number | null
  humidity: number | null
  turns: number | null
  /** Candling: eggs found clear / not developing, and removed. */
  clear: number | null
  notes: string
}

export type ItemCategory = 'feed' | 'supplement' | 'cleaning' | 'incubation' | 'feeding_eq' | 'drinking_eq' | 'vet' | 'packaging' | 'other'

export interface Item extends Base {
  name: string
  category: ItemCategory
  feedTypeId: string
  unit: Unit
  minStock: number | null
  supplier: string
  storage: string
  expiry: string
  archived: boolean
  notes: string
}

export type StockKind = 'opening' | 'purchase' | 'usage' | 'feeding' | 'adjust'
export interface StockMove extends Base {
  itemId: string
  date: string
  kind: StockKind
  /** Signed, in the item's unit. Purchases positive, usage negative. */
  qty: number
  /** Price paid for the whole purchase. */
  cost: number | null
  supplier: string
  feedingId: string
  moneyId: string
  notes: string
}

export type MoneyType = 'income' | 'expense'
export interface Money extends Base {
  type: MoneyType
  category: string
  amount: number
  currency: string
  date: string
  description: string
  qty: number | null
  party: string
  method: string
  target: TargetKind
  groupId: string
  birdId: string
  /** Record this was created from (stock purchase, bird sale), so it is never created twice. */
  linkId: string
  notes: string
}

export interface AppData {
  species: Species[]
  breeds: Breed[]
  groups: Group[]
  birds: Bird[]
  events: LifeEvent[]
  feedTypes: FeedType[]
  feedings: Feeding[]
  schedules: Schedule[]
  scheduleDone: ScheduleDone[]
  careLogs: CareLog[]
  tasks: Task[]
  taskLogs: TaskLog[]
  health: HealthRecord[]
  breedingGroups: BreedingGroup[]
  breedingRecords: BreedingRecord[]
  eggs: EggRecord[]
  batches: Batch[]
  batchLogs: BatchLog[]
  items: Item[]
  stock: StockMove[]
  money: Money[]
}

export interface CareItem {
  id: string
  label: string
}

export interface Settings {
  farmName: string
  currency: string
  weightUnit: 'g' | 'kg'
  volumeUnit: 'ml' | 'L'
  theme: 'system' | 'light' | 'dark'
  checklist: CareItem[]
  notifications: boolean
  /** Reminder time used for tasks without a time. */
  reminderTime: string
  onboarded: boolean
  seeded: boolean
}
