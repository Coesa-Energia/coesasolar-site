import type { Metadata } from "next"
import Script from "next/script"
import { AUTOBLOG_PROFILE } from "@/lib/autoblog-profile"
import { shouldLoadAnalytics } from "@/lib/analytics/should-track"
import { WhatsAppClickTracker } from "@/components/analytics/WhatsAppClickTracker"
import "../index.css"

const publicDescription = "Desconto de até 20% sobre a energia compensada, conforme a proposta. Energia solar por assinatura sem investimento inicial e sem obras."

// Next.js exige que os metadados sejam exportados pelo próprio arquivo de layout.
// eslint-disable-next-line react-refresh/only-export-components
export const metadata: Metadata = {
  title: `${AUTOBLOG_PROFILE.brand.orgName} - Energia Solar por Assinatura`,
  description: publicDescription,
  icons: { icon: "/favicon.png" },
  openGraph: {
    type: "website",
    title: `${AUTOBLOG_PROFILE.brand.orgName} - Energia Solar por Assinatura`,
    description: publicDescription,
    images: ["https://coesaenergia.com.br/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    site: "@CoesaSolar",
    title: `${AUTOBLOG_PROFILE.brand.orgName} - Energia Solar por Assinatura`,
    description: publicDescription,
    images: ["https://coesaenergia.com.br/og-image.png"],
  },
  verification: {
    // 2 códigos: o original (19/08, conta desconhecida) + o novo (02/09, projeto GCP
    // "coesasolar" dedicado, conta luisroquette@gmail.com) — array mantém as duas
    // verificações válidas ao mesmo tempo, sem derrubar a anterior.
    google: ["9qbmTBx08hIDy8NvgWnV837CnzUfYsRuiktCP4L_sOE", "79X7E36KKfbT-F_2dm_rhxKOygvrXaXSkKbCY8f18ZQ"],
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // GA4 plugado no perfil do autoblog — um lugar só pra ligar/desligar/trocar o ID.
  const gaMeasurementId = shouldLoadAnalytics() ? AUTOBLOG_PROFILE.integrations.googleAnalyticsMeasurementId : undefined;

  return (
    <html lang="pt-BR" suppressHydrationWarning className="motion-safe:scroll-smooth">
      <body>
        <WhatsAppClickTracker />
        {children}
        {gaMeasurementId && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaMeasurementId}`} strategy="lazyOnload" />
            <Script id="gtag-init" strategy="afterInteractive">
              {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${gaMeasurementId}');`}
            </Script>
          </>
        )}
      </body>
    </html>
  )
}
