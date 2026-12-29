import { IntlProvider } from 'react-intl';
import localizations from '../../src/i18n';
import CopilotQuotationItemWrapperCompact from '../../src/modules/copilot/components/quotation/CopilotQuotationItemWrapperCompact';
import ProductResultsSummary from '../../src/modules/copilot/components/ProductResultsSummary';
import ToolGrid from '../../src/modules/copilot/components/ToolGrid';
import useFormatWorkDurations from '../../src/modules/work/utils/useFormatWorkDurations';

const mountIn = (locale: 'en' | 'de', children) =>
  cy.mount(
    <IntlProvider locale={locale} messages={localizations[locale]}>
      {children}
    </IntlProvider>,
  );

const DAY = 24 * 60 * 60 * 1000;
const quotation = {
  _id: 'quotation',
  status: 'REQUESTED',
  created: new Date(Date.now() - 3 * DAY).toISOString(),
  expires: new Date(Date.now() + 2 * DAY + 1000).toISOString(),
};

const WorkDuration = () => {
  const { getDuration } = useFormatWorkDurations();
  return (
    <output>
      {getDuration({
        started: '2026-09-07T08:00:00Z',
        finished: '2026-09-07T10:05:00Z',
      })}
    </output>
  );
};

const expected = {
  en: {
    dates: ['3 days ago', 'in 2 days'],
    duration: '2 hours 5 minutes',
  },
  de: {
    dates: ['vor 3 Tagen', 'in 2 Tagen'],
    duration: '2 Stunden 5 Minuten',
  },
};

describe('localized texts', () => {
  (['en', 'de'] as const).forEach((locale) => {
    const { dates, duration } = expected[locale];

    it(`shows relative dates of a quotation in "${locale}"`, () => {
      mountIn(
        locale,
        <CopilotQuotationItemWrapperCompact quotation={quotation}>
          {null}
        </CopilotQuotationItemWrapperCompact>,
      );
      dates.forEach((date) => cy.contains(date));
    });

    it(`shows the duration of a work item in "${locale}"`, () => {
      mountIn(locale, <WorkDuration />);
      cy.get('output').should('have.text', duration);
    });
  });

  it('translates the message for missing Copilot tools', () => {
    mountIn(
      'de',
      <ToolGrid groupedTools={{}} loading={false} error="Offline" />,
    );
    cy.contains('h3', 'Werkzeuge konnten nicht geladen werden');
    cy.contains('Es werden die Standardwerkzeuge verwendet.');
  });

  it('counts the products of every status on its own', () => {
    mountIn(
      'en',
      <ProductResultsSummary
        products={[
          { status: 'ACTIVE' },
          { status: 'ACTIVE' },
          { status: 'DELETED' },
        ]}
      />,
    );
    cy.contains('2 Active');
    cy.contains('1 DELETED');
  });
});
