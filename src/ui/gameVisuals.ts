import type { DevelopmentCard, Harbor, Resource, Resources } from '../game/types'
import { RESOURCES } from '../game/types'

export const RESOURCE_LABEL: Record<Resource, string> = {
  brick: 'Brick',
  lumber: 'Lumber',
  ore: 'Ore',
  grain: 'Grain',
  wool: 'Wool',
}

export const DEVELOPMENT_CARDS = ['knight', 'road-building', 'year-of-plenty', 'monopoly', 'victory-point'] as const satisfies readonly DevelopmentCard[]

export const DEVELOPMENT_ART: Record<DevelopmentCard, string> = {
  knight: '/paint/card-knight.webp',
  'road-building': '/paint/card-road-building.webp',
  'year-of-plenty': '/paint/card-year-of-plenty.webp',
  monopoly: '/paint/card-monopoly.webp',
  'victory-point': '/paint/card-victory-point.webp',
}

export const DEVELOPMENT_NAME: Record<DevelopmentCard, string> = {
  knight: 'Knight',
  'road-building': 'Road Building',
  'year-of-plenty': 'Year of Plenty',
  monopoly: 'Monopoly',
  'victory-point': 'Victory Point',
}

export const DEVELOPMENT_SHORT: Record<DevelopmentCard, string> = {
  knight: 'Move the robber, take a card',
  'road-building': 'Lay two free roads',
  'year-of-plenty': 'Take any two goods',
  monopoly: 'Take all of one good',
  'victory-point': 'One hidden point',
}

/** Counts a partial resource map. */
export const resourceTotal = (values: Partial<Resources>) => RESOURCES.reduce((sum, resource) => sum + (values[resource] ?? 0), 0)

/** "2 lumber, 1 ore", or "nothing". Used in every trade label and live region. */
export const describeResources = (values: Partial<Resources>) => {
  const parts = RESOURCES.filter((resource) => values[resource]).map((resource) => `${values[resource]} ${RESOURCE_LABEL[resource].toLowerCase()}`)
  return parts.length ? parts.join(', ') : 'nothing'
}

export type BuildKind = 'road' | 'settlement' | 'city' | 'development'

export const BUILD_COSTS: Record<BuildKind, Partial<Resources>> = {
  road: { brick: 1, lumber: 1 },
  settlement: { brick: 1, lumber: 1, grain: 1, wool: 1 },
  city: { ore: 3, grain: 2 },
  development: { ore: 1, grain: 1, wool: 1 },
}


export const describeHarbour = ({ ratio, resource }: Harbor) => `${ratio} ${resource ? RESOURCE_LABEL[resource].toLowerCase() : 'of one good'} for any 1`
