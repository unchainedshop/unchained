import React from 'react';
import StatusProgress from '../../src/modules/common/components/StatusProgress';

const statusTypes = ['OPEN', 'PENDING', 'CONFIRMED', 'FULFILLED'].map(
  (value) => ({ value }),
);
const timeline = {
  OPEN: { id: 1, content: 'created', visible: true },
  PENDING: { id: 2, content: 'ordered', visible: true },
  CONFIRMED: { id: 3, content: 'confirmed', visible: true },
  FULFILLED: { id: 4, content: 'fulfilled', visible: true },
};
const order = {
  created: '2026-09-07T08:00:00Z',
  ordered: '2026-09-08T08:00:00Z',
  confirmed: '2026-09-09T08:00:00Z',
};

describe('StatusProgress', () => {
  it('shows the dates of reached steps only', () => {
    cy.viewport(1200, 800);
    cy.mount(
      <StatusProgress
        data={{ ...order, status: 'PENDING' }}
        statusTypes={statusTypes}
        timeline={timeline}
      />,
    );
    cy.get('body')
      .should('contain.text', '9/7/26')
      .and('contain.text', '9/8/26')
      .and('not.contain.text', '9/9/26');
  });

  it('does not hide the steps from assistive technology', () => {
    cy.viewport(1200, 800);
    cy.mount(
      <StatusProgress
        data={{ ...order, status: 'PENDING' }}
        statusTypes={statusTypes}
        timeline={{
          ...timeline,
          CONFIRMED: {
            ...timeline.CONFIRMED,
            Component: <button type="button">Confirm now</button>,
          },
        }}
      />,
    );
    cy.contains('button:visible', 'Confirm now')
      .closest('[aria-hidden="true"]')
      .should('not.exist');
  });

  it('marks only reached steps as done on small screens', () => {
    cy.viewport(390, 800);
    cy.mount(
      <StatusProgress
        data={{ ...order, status: 'CONFIRMED' }}
        statusTypes={[
          ...statusTypes.slice(0, 2),
          { value: 'REJECTED' },
          ...statusTypes.slice(2),
        ]}
        timeline={{
          OPEN: timeline.OPEN,
          PENDING: timeline.PENDING,
          REJECTED: { id: 3, content: 'rejected', visible: false },
          CONFIRMED: { ...timeline.CONFIRMED, id: 4 },
          FULFILLED: { ...timeline.FULFILLED, id: 5 },
        }}
      />,
    );
    cy.get('li:visible').should('have.length', 4);
    cy.get('li:visible svg').should('have.length', 3);
    cy.get('li:visible').last().find('svg').should('not.exist');
  });
});
