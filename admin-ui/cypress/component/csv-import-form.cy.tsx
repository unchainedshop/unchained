import React from 'react';
import CSVImportForm from '../../src/modules/common/components/CSVImportForm';

const files = [
  {
    key: 'products',
    label: 'Products CSV',
    requiredFields: ['_id', 'sku'],
    templateHeaders: ['_id', 'sku'],
  },
  {
    key: 'prices',
    label: 'Prices CSV',
    requiredFields: ['productId'],
    templateHeaders: ['productId'],
    optional: true,
  },
];

const mountForm = (onImport) =>
  cy.mount(
    <CSVImportForm<any>
      title="Import products"
      description="Pick your files"
      files={files as any}
      getReadyMessage={(counts: any) => `${counts.products} products ready`}
      onImport={onImport}
    />,
  );

const selectFile = (label: string, contents: string) =>
  cy.get(`input[type="file"][aria-label="${label}"]`).selectFile(
    {
      contents: Cypress.Buffer.from(contents),
      fileName: 'import.csv',
      mimeType: 'text/csv',
    },
    { force: true },
  );

describe('CSVImportForm', () => {
  it('imports the parsed rows of the selected files', () => {
    const onImport = cy.stub().resolves().as('import');
    mountForm(onImport);

    cy.contains('button', /^Import$/).should('be.disabled');
    cy.contains('button', 'Select Prices CSV').should('be.disabled');

    selectFile('Products CSV', '_id,sku\np1,A-1\np2,A-2\n');
    cy.contains('button', 'Products CSV selected').should('exist');
    cy.contains('2 products ready').should('be.visible');
    cy.contains('button', 'Select Prices CSV').should('be.enabled');

    cy.contains('button', /^Import$/).click();
    cy.get('@import').should((stub: any) => {
      const [{ products, prices }] = stub.firstCall.args;
      expect(products.map(({ sku }) => sku)).to.deep.eq(['A-1', 'A-2']);
      expect(prices).to.deep.eq([]);
    });
  });

  it('rejects a file without the required columns until it is corrected', () => {
    mountForm(cy.stub().resolves());

    selectFile('Products CSV', '_id,name\np1,Shoe\n');
    cy.get('[role="alert"]').should('contain.text', 'sku');
    cy.contains('button', /^Import$/).should('be.disabled');

    selectFile('Products CSV', '_id,sku\np1,A-1\n');
    cy.get('[role="alert"]').should('not.exist');
    cy.contains('button', /^Import$/).should('be.enabled');
  });
});
