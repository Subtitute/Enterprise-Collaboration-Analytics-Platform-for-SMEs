import { apiClient } from '@/lib/api-client';
import type { Customer, Deal, DealStage, PaginatedResponse, DealForecast, SalesPipeline } from '@/types';

export interface FetchCustomersParams {
  page?: number;
  limit?: number;
  search?: string;
}

export async function fetchCustomers(params: FetchCustomersParams = {}): Promise<PaginatedResponse<Customer>> {
  const { data } = await apiClient.get<PaginatedResponse<Customer>>('/customers', { params });
  return data;
}

export async function fetchCustomer(id: string): Promise<Customer> {
  const { data } = await apiClient.get<Customer>(`/customers/${id}`);
  return data;
}

export interface CreateCustomerPayload {
  name: string;
  email?: string;
  phone?: string;
  company?: string;
  notes?: string;
}

export async function createCustomer(payload: CreateCustomerPayload): Promise<Customer> {
  const { data } = await apiClient.post<Customer>('/customers', payload);
  return data;
}

// 17/09/2026: PATCH /customers/:id gio nhan them ownerUserId (tuy chon) de doi nguoi phu trach
// khach hang (CustomerDetailPage.tsx) - rieng UpdateCustomerDto (BE), KHONG co o CreateCustomerDto
// (nguoi phu trach ban dau do BE tu gan luc tao, khong chon duoc qua form tao moi) nen tach thanh
// kieu rieng thay vi nhet vao CreateCustomerPayload. BE da xac thuc PERMISSIONS.CUSTOMER_UPDATE
// truoc khi cho goi ca endpoint nay (khong rieng truong ownerUserId).
export type UpdateCustomerPayload = Partial<CreateCustomerPayload> & { ownerUserId?: string };

export async function updateCustomer(id: string, payload: UpdateCustomerPayload): Promise<Customer> {
  const { data } = await apiClient.patch<Customer>(`/customers/${id}`, payload);
  return data;
}

export async function deleteCustomer(id: string): Promise<void> {
  await apiClient.delete(`/customers/${id}`);
}

export interface FetchDealsParams {
  customerId?: string;
  stage?: DealStage;
  limit?: number;
  // 10/12/2026: loc theo quy trinh.
  pipelineId?: string;
}

export async function fetchDeals(params: FetchDealsParams = {}): Promise<Deal[]> {
  const { data } = await apiClient.get<PaginatedResponse<Deal>>('/deals', { params: { limit: 500, ...params } });
  return data.data;
}

export interface CreateDealPayload {
  customerId: string;
  title: string;
  value?: number;
  expectedCloseDate?: string;
  // 10/12/2026: quy trinh tuy chon (thieu = quy trinh mac dinh).
  pipelineId?: string;
}

export async function createDeal(payload: CreateDealPayload): Promise<Deal> {
  const { data } = await apiClient.post<Deal>('/deals', payload);
  return data;
}

export async function updateDeal(id: string, payload: Partial<Omit<CreateDealPayload, 'customerId'>>): Promise<Deal> {
  const { data } = await apiClient.patch<Deal>(`/deals/${id}`, payload);
  return data;
}

export async function deleteDeal(id: string): Promise<void> {
  await apiClient.delete(`/deals/${id}`);
}

// 10/12/2026: chuyen giai doan theo id giai doan cua quy trinh (thay gia tri DealStage co dinh).
export async function updateDealStage(id: string, stageId: string): Promise<Deal> {
  const { data } = await apiClient.patch<Deal>(`/deals/${id}/stage`, { stageId });
  return data;
}

export async function changeDealPipeline(id: string, pipelineId: string): Promise<Deal> {
  const { data } = await apiClient.patch<Deal>(`/deals/${id}/pipeline`, { pipelineId });
  return data;
}

// 10/12/2026: quy trinh ban hang tu cau hinh + du bao doanh thu theo xac suat chot.
export const pipelinesApi = {
  list: async (): Promise<SalesPipeline[]> => (await apiClient.get<SalesPipeline[]>('/pipelines')).data,
  create: async (body: { name: string; description?: string; stages: Array<{ name: string; probability: number }> }) => (await apiClient.post<SalesPipeline>('/pipelines', body)).data,
  update: async (id: string, body: Partial<Pick<SalesPipeline, 'name' | 'description' | 'isActive' | 'isDefault'>>) => (await apiClient.patch<SalesPipeline>(`/pipelines/${id}`, body)).data,
  remove: async (id: string) => { await apiClient.delete(`/pipelines/${id}`); },
  addStage: async (id: string, body: { name: string; probability: number }) => (await apiClient.post<SalesPipeline>(`/pipelines/${id}/stages`, body)).data,
  updateStage: async (stageId: string, body: { name?: string; probability?: number }) => (await apiClient.patch<SalesPipeline>(`/pipelines/stages/${stageId}`, body)).data,
  removeStage: async (stageId: string, moveTo?: string) => (await apiClient.delete<SalesPipeline>(`/pipelines/stages/${stageId}`, { params: moveTo ? { moveTo } : {} })).data,
  reorder: async (id: string, stageIds: string[]) => (await apiClient.put<SalesPipeline>(`/pipelines/${id}/stages/order`, { stageIds })).data,
  forecast: async (pipelineId?: string): Promise<DealForecast> => (await apiClient.get<DealForecast>('/deals/forecast', { params: pipelineId ? { pipelineId } : {} })).data,
};
