export interface SaleLine { productId: string; quantity: number; unitPrice: number }
export interface Sale { id: string; number: string; storeId: string; lines: SaleLine[]; total: number }
