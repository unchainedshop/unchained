import { useState, type ComponentType } from 'react';
import { IRoleAction } from '../../src/gql/types';
import AuthContext from '../../src/modules/Auth/AuthContext';
import { checkAccess } from '../../src/modules/Auth/permissionConfig';
import UserExport from '../../src/modules/accounts/components/UserExport';
import AssortmentExport from '../../src/modules/assortment/components/AssortmentExport';
import AssortmentImport from '../../src/modules/assortment/components/AssortmentImport';
import AppContext from '../../src/modules/common/components/AppContext';
import FilterExport from '../../src/modules/filter/components/FilterExport';
import FilterImport from '../../src/modules/filter/components/FilterImport';
import ProductExport from '../../src/modules/product/components/ProductExport';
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

  const EXPORT_ACTIONS = [
    IRoleAction.ManageWorker,
    IRoleAction.ViewWork,
    IRoleAction.ViewWorkQueue,
  ];

  // starts with all permissions, so that the button is known to be loaded
  // before one of them is taken away
  const ExportWithRevocation = ({ children, revoked }) => {
    const [isRevoked, setIsRevoked] = useState(false);
    const hasRole = (action) =>
      EXPORT_ACTIONS.includes(action) && !(isRevoked && action === revoked);

    return (
      <AuthContext.Provider value={{ isAdmin: () => false, hasRole }}>
        <ModalWrapper>
          <button type="button" onClick={() => setIsRevoked(true)}>
            Revoke
          </button>
          {children}
        </ModalWrapper>
      </AuthContext.Provider>
    );
  };

  const exportsByName = {
    product: <ProductExport />,
    filter: <FilterExport />,
    assortment: <AssortmentExport />,
    user: <UserExport userId="user" />,
  };

  const expectExportToNeed = (name: string, revoked: IRoleAction) => {
    cy.mount(
      <ExportWithRevocation revoked={revoked}>
        {exportsByName[name]}
      </ExportWithRevocation>,
    );
    cy.contains('button', 'Export').should('be.visible');
    cy.contains('button', 'Revoke').click();
    cy.contains('button', 'Export').should('not.exist');
  };

  Object.keys(exportsByName).forEach((name) => {
    it(`hides the ${name} export when it could not be started`, () => {
      expectExportToNeed(name, IRoleAction.ManageWorker);
    });
  });

  [IRoleAction.ViewWork, IRoleAction.ViewWorkQueue].forEach((action) => {
    it(`hides the export when its result could not be opened (${action})`, () => {
      expectExportToNeed('user', action);
    });
  });
});
