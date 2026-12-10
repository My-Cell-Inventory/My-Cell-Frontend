export type LocalStatus = 'active' | 'inactive'

export interface LocalRecord {
  id: string
  name: string
  address: string
  managerId: string | null
  managerName: string | null
  status: LocalStatus
}

export interface SellerRecord {
  id: string
  name: string
  localId: string
  salesCount: number
  damagedCount: number
  status: LocalStatus
}

export interface LocalFormValues {
  name: string
  address: string
}

export interface SellerFormValues {
  name: string
  localId: string
}
