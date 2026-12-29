import type { ComponentType } from 'react';
import { IRoleAction } from '../../src/gql/types';
import AuthContext from '../../src/modules/Auth/AuthContext';
import { checkAccess } from '../../src/modules/Auth/permissionConfig';
import AssortmentImport from '../../src/modules/assortment/components/AssortmentImport';
import AppContext from '../../src/modules/common/components/AppContext';
import FilterImport from '../../src/modules/filter/components/FilterImport';
import ProductImport from '../../src/modules/product/components/ProductImport';
import ModalWrapper from '../../src/modules/modal/components/ModalWrapper';

describe('permissions', () => {
  ['delivery', 'payment', 'warehousing'].forEach((type) => {
    it(`lets a user with the view permission see the ${type} providers`, () => {
      const name = `${type.charAt(0).toUpperCase()}${type.slice(1)}Providers`;
      const viewer = { _id: 'user', allowedActions: [`view${name}`] };
      const stranger = { _id: 'user', allowedActions: ['viewProducts'] };

      expect(checkAccess(viewer, `/${type}-provider`)).to.equal(true);
      expect(checkAccess(viewer, `/${type}-provider/new`)).to.equal(false);
      expect(checkAccess(stranger, `/${type}-provider`)).to.equal(false);
    });
  });

  const imports = {
    filter: { Import: FilterImport, action: IRoleAction.ManageFilters },
    product: { Import: ProductImport, action: IRoleAction.ManageProducts },
    assortment: {
      Import: AssortmentImport,
      action: IRoleAction.ManageAssortments,
    },
  };

  const mountImport = (Import: ComponentType, allowedActions: IRoleAction[]) =>
    cy.mount(
      <AuthContext.Provider
        value={{
          isAdmin: () => false,
          hasRole: (action) => allowedActions.includes(action as IRoleAction),
        }}
      >
        <AppContext.Provider
          value={{ selectedLocale: 'en', languageDialectList: [] } as any}
        >
          <ModalWrapper>
            <p>List</p>
            <Import />
          </ModalWrapper>
        </AppContext.Provider>
      </AuthContext.Provider>,
    );

  Object.entries(imports).forEach(([name, { Import, action }]) => {
    it(`offers the ${name} import with both required permissions`, () => {
      mountImport(Import, [action, IRoleAction.ManageWorker]);
      cy.contains('button', 'Import').should('be.enabled');
    });

    it(`hides the ${name} import when it could not be started`, () => {
      mountImport(Import, [action]);
      cy.contains('p', 'List');
      cy.contains('button', 'Import').should('not.exist');
    });
  });

  it('hides the filter import from users who only manage products', () => {
    mountImport(FilterImport, [
      IRoleAction.ManageProducts,
      IRoleAction.ManageWorker,
    ]);
    cy.contains('p', 'List');
    cy.contains('button', 'Import').should('not.exist');
  });
});
