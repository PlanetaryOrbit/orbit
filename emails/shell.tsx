import * as React from 'react';
import {
  Html,
  Head,
  Body,
  Container,
  Section,
  Row,
  Column,
  Img,
  Text,
  Font,
  Heading,
  Link,
} from 'react-email';

export interface InfoItem {
  label: string;
  value: string;
}

export interface EmailShellProps {
  title?: string;
  mainText?: string;
  items?: InfoItem[];
  reason?: string;
  /** Shown in the greeting. Defaults to a neutral salutation. */
  username?: string;
}

const COLUMNS = 3;

const MAIN_SITE = 'https://planetaryapp.cloud';
const COMPANY_NAME = 'Sleepy Lab Innovations Inc.';
const COMPANY_ADDRESS = '4504 Meg Ave, Elizabethtown, ON K6T 1A4, Canada';
const CONTACT_EMAIL = 'contact@sleepylab.ca';

// Falls back to "/static" so the react-email preview works without env vars.
export const baseUrl =
  process.env.NEXTAUTH_URL ||
  process.env.PLANETARY_CLOUD_URL ||
  process.env.PUBLIC_URL ||
  '/static';

const fontFamily = 'Inter, Helvetica, Arial, sans-serif';

function chunk<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    rows.push(items.slice(i, i + size));
  }
  return rows;
}

const footerText = {
  margin: '0 0 8px',
  color: '#8a8a8a',
  fontFamily,
  fontSize: '12px',
  lineHeight: '18px',
  textAlign: 'center' as const,
};
const footerLink = { color: '#8a8a8a', textDecoration: 'underline' };

export default function EmailShell({
  title = 'Hello!!',
  mainText = 'Here you can find a bunch of Information:',
  items = [
    { label: 'Label', value: 'Value' },
    { label: 'Label', value: 'Value' },
    { label: 'Label', value: 'Value' },
    { label: 'Label', value: 'Value' },
    { label: 'Label', value: 'Value' },
    { label: 'Label', value: 'Value' },
  ],
  reason = "You're receiving this email because you have an account on Orbit.",
  username = 'there',
}: EmailShellProps) {
  const base = baseUrl.replace(/\/$/, '');

  // In the preview, base is a relative "/static", so links fall back to the main site
  const appUrl = base.startsWith('http') ? base : MAIN_SITE;
  const unsubscribeUrl = `${appUrl}/settings?tab=email`;
  const preferencesUrl = `${appUrl}/settings`;
  const privacyUrl = `${MAIN_SITE}/privacy`;
  const termsUrl = `${MAIN_SITE}/terms`;

  let host = base;
  try {
    host = new URL(base).host;
  } catch {
    // relative preview path, show as is
  }

  return (
    <Html>
      <Head>
        <Font
          fontFamily='Inter'
          fallbackFontFamily={['Helvetica', 'Arial', 'sans-serif']}
          webFont={{
            url: `${base}/fonts/InterVariable.ttf`,
            format: 'truetype',
          }}
          fontWeight='100 900'
          fontStyle='normal'
        />
        <title>Orbit</title>
      </Head>
      <Body
        style={{
          margin: 0,
          padding: '40px 0',
          backgroundColor: '#f6f6f6',
          fontFamily,
        }}
      >
        <Container style={{ maxWidth: '600px', margin: '0 auto' }}>
          <Section
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #e5e5e5',
              borderRadius: '12px',
              borderCollapse: 'separate',
              overflow: 'hidden',
            }}
          >
            {/* Header with background image */}
            <Section
              style={{
                backgroundColor: '#111111',
                backgroundImage: `url(${base}/bg.png)`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
                padding: '32px',
              }}
            >
              <Row>
                <Column style={{ width: '40px', verticalAlign: 'middle' }}>
                  <Img
                    src={`${base}/orbit.svg`}
                    alt=''
                    width='32'
                    height='32'
                    style={{ display: 'block' }}
                  />
                </Column>
                <Column style={{ verticalAlign: 'middle' }}>
                  <Text
                    style={{
                      margin: 0,
                      color: '#ffffff',
                      fontFamily,
                      fontSize: '20px',
                      fontWeight: 700,
                    }}
                  >
                    Orbit
                  </Text>
                </Column>
              </Row>
              <Heading
                as='h1'
                style={{
                  margin: '48px 0 0',
                  color: '#ffffff',
                  fontFamily,
                  fontSize: '32px',
                  fontWeight: 500,
                  lineHeight: '40px',
                }}
              >
                {title}
              </Heading>
            </Section>

            {/* Body content */}
            <Section style={{ padding: '32px' }}>
              <Text
                style={{
                  margin: 0,
                  color: '#111111',
                  fontFamily,
                  fontSize: '16px',
                  lineHeight: '24px',
                }}
              >
                Hiii <span style={{ fontWeight: 700 }}>{username}</span>! 👋
              </Text>

              <Text
                style={{
                  margin: '16px 0 0',
                  color: '#111111',
                  fontFamily,
                  fontSize: '16px',
                  lineHeight: '24px',
                }}
              >
                {mainText}
              </Text>

              {/* Info grid */}
              <Section
                style={{
                  marginTop: '24px',
                  backgroundColor: '#ededed',
                  borderRadius: '8px',
                  padding: '16px 20px',
                }}
              >
                {chunk(items, COLUMNS).map((row, rowIndex, rows) => (
                  <Row key={rowIndex}>
                    {Array.from({ length: COLUMNS }).map((_, colIndex) => {
                      const item = row[colIndex];
                      return (
                        <Column
                          key={colIndex}
                          style={{
                            width: `${100 / COLUMNS}%`,
                            verticalAlign: 'top',
                            paddingBottom: rowIndex < rows.length - 1 ? '16px' : 0,
                          }}
                        >
                          {item && (
                            <>
                              <Text
                                style={{
                                  margin: 0,
                                  color: '#666666',
                                  fontFamily,
                                  fontSize: '12px',
                                  lineHeight: '16px',
                                  fontWeight: 800,
                                }}
                              >
                                {item.label}
                              </Text>
                              <Text
                                style={{
                                  margin: '2px 0 0',
                                  color: '#111111',
                                  fontFamily,
                                  fontSize: '16px',
                                  lineHeight: '24px',
                                  fontWeight: 400,
                                }}
                              >
                                {item.value}
                              </Text>
                            </>
                          )}
                        </Column>
                      );
                    })}
                  </Row>
                ))}
              </Section>
            </Section>

            {/* Footer */}
            <Section style={{ padding: '0px 16px 24px 16px' }}>
              <Text style={footerText}>{reason}</Text>

              <Text style={footerText}>
                <Link
                  href={unsubscribeUrl}
                  style={footerLink}
                >
                  Unsubscribe
                </Link>
                {' · '}
                <Link
                  href={preferencesUrl}
                  style={footerLink}
                >
                  Email preferences
                </Link>
                {' · '}
                <Link
                  href={privacyUrl}
                  style={footerLink}
                >
                  Privacy Policy
                </Link>
                {' · '}
                <Link
                  href={termsUrl}
                  style={footerLink}
                >
                  Terms of Service
                </Link>
              </Text>

              <Text style={footerText}>
                This email was sent from {host}
                {' · '}
                Questions?{' '}
                <Link
                  href={`mailto:${CONTACT_EMAIL}`}
                  style={footerLink}
                >
                  {CONTACT_EMAIL}
                </Link>
              </Text>

              <Text style={{ ...footerText, margin: 0 }}>
                © {new Date().getFullYear()} {COMPANY_NAME}
                <br />
                {COMPANY_ADDRESS}
              </Text>
            </Section>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

EmailShell.PreviewProps = {
  title: 'Hello!!',
  mainText: 'Here you can find a bunch of Information:',
} satisfies EmailShellProps;
