import { IRoleAction } from '../../src/gql/types';
import AuthContext from '../../src/modules/Auth/AuthContext';
import { checkAccess } from '../../src/modules/Auth/permissionConfig';
import AppContext from '../../src/modules/common/components/AppContext';
import FilterImport from '../../src/modules/filter/components/FilterImport';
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

  const mountImport = (allowedAction: IRoleAction) =>
    cy.mount(
      <AuthContext.Provider
        value={{
          isAdmin: () => false,
          hasRole: (action) => action === allowedAction,
        }}
      >
        <AppContext.Provider
          value={{ selectedLocale: 'en', languageDialectList: [] } as any}
        >
          <ModalWrapper>
            <p>Filters</p>
            <FilterImport />
          </ModalWrapper>
        </AppContext.Provider>
      </AuthContext.Provider>,
    );

  it('offers the filter import to users who manage filters', () => {
    mountImport(IRoleAction.ManageFilters);
    cy.contains('button', 'Import').should('be.enabled');
  });

  it('hides the filter import from users who only manage products', () => {
    mountImport(IRoleAction.ManageProducts);
    cy.contains('p', 'Filters');
    cy.contains('button', 'Import').should('not.exist');
  });
});
