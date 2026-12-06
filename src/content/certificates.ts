/** Certifications with their PDF credentials in public/assets. Verbatim from the previous site. */

export interface Certificate {
  id: string
  name: string
  issuer: string
  year: string
  file: string
}

export const certificatesSection = {
  label: 'Certifications',
  heading: 'Certifications earned along the way.',
  linkText: 'View credential',
} as const

export const certificates: readonly Certificate[] = [
  {
    id: 'web-app-hacking',
    name: 'Web Application Hacking and Defense',
    issuer: 'Condition Zebra',
    year: '2024',
    file: '/assets/R001174-Safwan-Hakim-Bin-Yacob.pdf',
  },
  {
    id: 'owasp-foundation',
    name: 'OWASP Security Foundation',
    issuer: 'OWASP Foundation',
    year: '2022',
    file: '/assets/Safwan_Hakim_owasp.pdf',
  },
  {
    id: 'iot-security',
    name: 'IoT Security Certification',
    issuer: 'Tertiary Courses',
    year: '2021',
    file: '/assets/E-cert_IoT_Security_Safwan_Hakim.pdf',
  },
  {
    id: 'industry-4',
    name: 'Industry 4.0 E-Certification',
    issuer: 'Tertiary Courses',
    year: '2021',
    file: '/assets/IR4.0_E-Cert_Safwan_Hakim_Bin_Yacob.pdf',
  },
]
