export interface Project {
  name: string
  repository: string
  kind?: 'game' | 'dashboard'
  role: string
  url: `https://github.com/${string}` | `/${string}`
}

export const projects: Project[] = [
  {
    name: 'RIDT',
    repository: 'preenet/RIDT',
    role: 'Undergraduate project',
    kind: 'dashboard',
    url: '/project/ridt',
  },
  {
    name: 'Sunset Crossing',
    repository: 'm4n9o / sunset-crossing',
    role: 'Arcade game',
    kind: 'game',
    url: '/project/sunset-crossing',
  },
  {
    name: 'Magpie Screen',
    repository: 'sywyyhykkk/magpie-screen',
    role: 'Own project',
    url: 'https://github.com/sywyyhykkk/magpie-screen',
  },
  {
    name: 'UIgly',
    repository: 'sywyyhykkk/uigly',
    role: 'Own project',
    url: '/project/uigly',
  },
  {
    name: 'another-me',
    repository: 'sywyyhykkk/another-me',
    role: 'Contributed project',
    url: 'https://github.com/sywyyhykkk/another-me',
  },
]
