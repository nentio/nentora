import { getRouteApi } from '@tanstack/react-router'

const projectRoute = getRouteApi('/app/projects/$projectId')

export function useProjectId() {
  return projectRoute.useParams().projectId
}
