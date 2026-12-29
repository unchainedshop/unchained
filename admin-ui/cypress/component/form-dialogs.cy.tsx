import { useEffect } from 'react';
import TagListForm from '../../src/components/ui/Tag/TagListForm';
import AuthContext from '../../src/modules/Auth/AuthContext';
import AppContext from '../../src/modules/common/components/AppContext';
import FilterOptionForm from '../../src/modules/filter/components/FilterOptionForm';
import ModalWrapper from '../../src/modules/modal/components/ModalWrapper';
import useModal from '../../src/modules/modal/hooks/useModal';
import ProductAssignmentScaffoldForm from '../../src/modules/product/components/ProductAssignmentScaffoldForm';
import ProductReviewReportCommentForm from '../../src/modules/product-review/components/ProductReviewReportCommentForm';

const OpenModal = ({ children }) => {
  const { setModal } = useModal();
  useEffect(() => {
    setModal(children);
  }, []);
  return null;
};

const submit = async () => ({ success: true });
const dialogs = {
  'Add filter option': <FilterOptionForm onSubmit={submit} onCancel={submit} />,
  'Scaffold variation product': (
    <ProductAssignmentScaffoldForm
      proxyProduct={{ _id: 'proxy', texts: { title: 'Shirt' } }}
      vectors={[]}
      optionTitles={['Red']}
      onSuccess={submit}
    />
  ),
  'Report review': (
    <ProductReviewReportCommentForm
      onSubmit={submit}
      onSubmitSuccess={async () => true}
    />
  ),
  'Edit tags': <TagListForm tags={[]} onSubmit={submit} onCancel={submit} />,
};

describe('form dialogs', () => {
  Object.entries(dialogs).forEach(([title, form]) => {
    it(`announces "${title}" as the name of the dialog`, () => {
      cy.mount(
        <AuthContext.Provider
          value={{ isAdmin: () => true, hasRole: () => true }}
        >
          <AppContext.Provider
            value={{ selectedLocale: 'en', languageDialectList: [] } as any}
          >
            <ModalWrapper>
              <OpenModal>{form}</OpenModal>
            </ModalWrapper>
          </AppContext.Provider>
        </AuthContext.Provider>,
      );

      cy.contains('h3', title).should('be.visible');
      cy.get('[role="dialog"][aria-labelledby]')
        .invoke('attr', 'aria-labelledby')
        .then((id) => cy.get(`[id="${id}"]`).should('have.text', title));
    });
  });
});
