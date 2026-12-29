import React from 'react';
import { ToastContainer } from 'react-toastify';
import ModalWrapper from '../../src/modules/modal/components/ModalWrapper';
import useConfirmAction from '../../src/modules/modal/hooks/useConfirmAction';

const Harness = (props) => {
  const confirmAction = useConfirmAction();
  return (
    <button
      type="button"
      data-cy="delete"
      onClick={() =>
        confirmAction({
          headerText: 'Delete language',
          message: 'Really?',
          okText: 'Delete it',
          successMessage: 'Language deleted',
          ...props,
        })
      }
    >
      Delete
    </button>
  );
};

const mountHarness = (props) =>
  cy.mount(
    <ModalWrapper>
      <Harness {...props} />
      <ToastContainer />
    </ModalWrapper>,
  );

describe('useConfirmAction', () => {
  it('runs the action once confirmed and reports the success', () => {
    const onConfirm = cy.stub().resolves().as('confirm');
    const onSuccess = cy.stub().as('success');
    mountHarness({ onConfirm, onSuccess });

    cy.get('[data-cy="delete"]').click();
    cy.contains('Really?').should('be.visible');
    cy.get('@confirm').should('not.have.been.called');

    cy.get('#danger_continue').should('contain.text', 'Delete it').click();
    cy.get('@confirm').should('have.been.calledOnce');
    cy.get('@success').should('have.been.calledOnce');
    cy.contains('Language deleted').should('be.visible');
    cy.get('#danger_continue').should('not.exist');
  });

  it('does nothing when it is cancelled', () => {
    const onConfirm = cy.stub().resolves().as('confirm');
    mountHarness({ onConfirm });

    cy.get('[data-cy="delete"]').click();
    cy.get('#danger_cancel').click();
    cy.get('#danger_cancel').should('not.exist');
    cy.get('@confirm').should('not.have.been.called');
  });

  it('shows the message of a failed action and skips the follow-up', () => {
    const onConfirm = cy.stub().rejects(new Error('Language is in use'));
    const onSuccess = cy.stub().as('success');
    mountHarness({ onConfirm, onSuccess });

    cy.get('[data-cy="delete"]').click();
    cy.get('#danger_continue').click();
    cy.contains('Language is in use').should('be.visible');
    cy.contains('Language deleted').should('not.exist');
    cy.get('@success').should('not.have.been.called');
  });

  it('translates known errors', () => {
    const onConfirm = cy.stub().rejects(new Error('raw'));
    mountHarness({ onConfirm, getErrorMessage: () => 'Readable reason' });

    cy.get('[data-cy="delete"]').click();
    cy.get('#danger_continue').click();
    cy.contains('Readable reason').should('be.visible');
  });

  it('names the dialog by its title', () => {
    mountHarness({ onConfirm: cy.stub().resolves() });

    cy.get('[data-cy="delete"]').click();
    cy.get('[role="dialog"]')
      .invoke('attr', 'aria-labelledby')
      .then((id) => cy.get(`[id="${id}"]`))
      .should('have.text', 'Delete language');
  });
});
