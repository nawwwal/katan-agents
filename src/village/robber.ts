type RobberPose = { stage: 'called' | 'armed'; candidateHexId: string | undefined }

let current: RobberPose = { stage: 'called', candidateHexId: undefined }

export const robberPose = () => current

export const setRobberPose = (patch: Partial<RobberPose>) => {
  current = { ...current, ...patch }
}
