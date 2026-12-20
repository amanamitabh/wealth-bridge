import { useQuery } from '@tanstack/react-query'
import { reviewerApi } from '../../api/reviewer'

export const reviewKeys = {
  all: ['review'] as const,
  products: ['review', 'products'] as const,
  applications: ['review', 'applications'] as const,
  application: (id: string) => ['review', 'applications', id] as const,
  documents: ['review', 'documents'] as const,
}

export const useProducts = () =>
  useQuery({ queryKey: reviewKeys.products, queryFn: reviewerApi.products, staleTime: 5 * 60_000 })

export const useApplicationQueue = () =>
  useQuery({ queryKey: reviewKeys.applications, queryFn: reviewerApi.applicationQueue })

export const useReviewApplication = (id: string) =>
  useQuery({ queryKey: reviewKeys.application(id), queryFn: () => reviewerApi.application(id), retry: false })

export const useDocumentQueue = () =>
  useQuery({ queryKey: reviewKeys.documents, queryFn: reviewerApi.documentQueue })

/** Map productId -> product name for display. */
export function useProductNames() {
  const { data } = useProducts()
  return (productId: string) => data?.find((p) => p.id === productId)?.name ?? 'Unknown product'
}

export const shortId = (id: string) => id.slice(0, 8)
