import React, { useState } from 'react';
import SelectOptions from '../../src/modules/common/components/SelectOptions';
import Table from '../../src/modules/common/components/Table';
import TableActionsMenu from '../../src/modules/common/components/TableActionsMenu';
import Form from '../../src/modules/forms/components/Form';
import useForm from '../../src/modules/forms/hooks/useForm';
import FormErrors from '../../src/components/ui/form/FormErrors';
import PasswordField from '../../src/components/ui/form/PasswordField';
import Toggle from '../../src/components/ui/Toggle';
import TextField from '../../src/components/ui/form/TextField';

describe('row actions menu', () => {
  const trigger = 'button[aria-label="Actions menu"]';

  it('toggles with its trigger and closes with a click outside', () => {
    cy.mount(
      <div style={{ padding: 200 }}>
        <p>Outside</p>
        <TableActionsMenu onEdit={cy.stub()} onDelete={cy.stub()} />
      </div>,
    );
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false').click();
    cy.get(trigger).should('have.attr', 'aria-expanded', 'true');
    cy.contains('button', 'Edit').should('be.visible');
    cy.get(trigger).click();
    cy.contains('button', 'Edit').should('not.exist');

    cy.get(trigger).click();
    cy.contains('p', 'Outside').click();
    cy.contains('button', 'Edit').should('not.exist');
  });

  it('moves the focus into the menu and back to the trigger', () => {
    cy.mount(<TableActionsMenu onEdit={cy.stub()} onDelete={cy.stub()} />);
    cy.get(trigger).click();
    cy.focused().should('contain.text', 'Edit').type('{esc}');
    cy.contains('button', 'Edit').should('not.exist');
    cy.focused().should('have.attr', 'aria-label', 'Actions menu');
  });
});

describe('status listbox', () => {
  const mountOptions = (props = {}) => {
    const deactivate = cy.stub().as('deactivate');
    cy.mount(
      <SelectOptions
        type="Filter"
        options={
          [
            {
              id: 'activate',
              title: 'Activate',
              current: true,
              onClick: cy.stub(),
            },
            {
              id: 'deactivate',
              title: 'Deactivate',
              onClick: deactivate,
              ...props,
            },
          ] as any
        }
      />,
    );
  };

  it('selects with the keyboard', () => {
    mountOptions();
    cy.get('#activate button').focus().type('{downarrow}');
    cy.get('[role="listbox"]').type('{downarrow}{enter}');
    cy.get('@deactivate').should('have.been.calledOnce');
  });

  it('selects once with the mouse', () => {
    mountOptions();
    cy.get('#activate button').click();
    cy.contains('[role="option"]', 'Deactivate').click();
    cy.get('@deactivate').should('have.been.calledOnce');
  });

  it('ignores disabled options', () => {
    mountOptions({ disable: true });
    cy.get('#activate button').click();
    cy.contains('[role="option"]', 'Deactivate').click({ force: true });
    cy.get('@deactivate').should('not.have.been.called');
  });
});

describe('sortable table header', () => {
  const mountTable = (sort?: string) =>
    cy.mount(
      <Table>
        <Table.Row header enablesort>
          <Table.Cell sortKey="name">Name</Table.Cell>
        </Table.Row>
      </Table>,
      { router: { query: sort ? { sort } : {} } } as any,
    );

  [
    { sort: undefined, ariaSort: 'none', next: 'name_ASC' },
    { sort: 'name_ASC', ariaSort: 'ascending', next: 'name_DESC' },
    { sort: 'name_DESC', ariaSort: 'descending', next: null },
  ].forEach(({ sort, ariaSort, next }) => {
    it(`announces "${ariaSort}" and continues with ${next || 'no sorting'}`, () => {
      mountTable(sort);
      cy.get('th').should('have.attr', 'aria-sort', ariaSort);
      cy.get('th button').focus().click();
      cy.get('@router:push').should((push: any) => {
        const params = new URLSearchParams(push.lastCall.args[0].query);
        expect(params.get('sort') || null).to.eq(next);
      });
    });
  });
});

describe('toggle', () => {
  it('undoes the first click when it is clicked again right away', () => {
    cy.mount(<Toggle toggleKey="includeInactive" toggleText="Inactive" />);
    cy.contains('label', 'Inactive').click();
    cy.get('button[role="switch"]').click();
    cy.get('@router:push').should((push: any) => {
      const values = push.args.map(([{ query }]) =>
        new URLSearchParams(query).get('includeInactive'),
      );
      expect(values).to.deep.eq(['true', 'false']);
    });
  });
});

describe('form fields', () => {
  const Harness = ({ submit }) => {
    const form = useForm({ submit, initialValues: { title: '', secret: 'x' } });
    return (
      <Form form={form}>
        <TextField name="title" label="Title" required />
        <PasswordField name="secret" label="Secret" />
        <FormErrors />
        <button type="submit">Send</button>
      </Form>
    );
  };

  it('describes an invalid field to assistive technology', () => {
    cy.mount(<Harness submit={cy.stub()} />);
    cy.get('input[name="title"]')
      .should('have.attr', 'aria-required', 'true')
      .and('not.have.attr', 'aria-invalid');
    cy.contains('button', 'Send').click();
    cy.get('input[name="title"]')
      .should('have.attr', 'aria-invalid', 'true')
      .invoke('attr', 'aria-describedby')
      .then((id) => cy.get(`[id="${id}"]`))
      .should('have.attr', 'role', 'alert')
      .and('contain.text', 'Title');
  });

  it('shows the password on request', () => {
    cy.mount(<Harness submit={cy.stub()} />);
    cy.get('input[name="secret"]').should('have.attr', 'type', 'password');
    cy.get('button[aria-label="Show password"]').click();
    cy.get('input[name="secret"]').should('have.attr', 'type', 'text');
  });

  it('renders server errors as text and never as markup', () => {
    const submit = cy.stub().resolves({
      success: false,
      error: [{ errors: [{ message: '<img src="x" data-cy="injected">' }] }],
    });
    cy.mount(<Harness submit={submit} />);
    cy.get('input[name="title"]').type('Shoe');
    cy.contains('button', 'Send').click();
    cy.get('[role="alert"]').should('contain.text', '<img');
    cy.get('[data-cy="injected"]').should('not.exist');
  });
});
