import React from 'react';
import useListQuery from '../../src/modules/common/hooks/useListQuery';
import { normalizeQuery } from '../../src/modules/common/utils/utils';

const Harness = ({ search = '' }) => {
  const { setQueryString, push: _push, ...state } = useListQuery();
  return (
    <>
      <output data-cy="state">{JSON.stringify(state)}</output>
      <button type="button" onClick={() => setQueryString(search)}>
        Search
      </button>
    </>
  );
};

const mountWithQuery = (query, search?: string) =>
  cy.mount(<Harness search={search} />, { router: { query } } as any);

const readState = () =>
  cy
    .get('[data-cy="state"]')
    .invoke('text')
    .then((text) => JSON.parse(text));

describe('useListQuery', () => {
  it('falls back to the defaults of a list', () => {
    mountWithQuery({});
    readState().should((state) => {
      expect(state.limit).to.be.greaterThan(0);
      expect(state.offset).to.eq(0);
      expect(state.includeInactive).to.eq(true);
      expect(state).not.to.have.property('tags');
      expect(state).not.to.have.property('queryString');
    });
  });

  it('reads search, paging, tags and the inactive switch from the URL', () => {
    mountWithQuery({
      queryString: 'shoe',
      limit: '10',
      skip: '20',
      tags: 'new,sale',
      includeInactive: 'false',
    });
    readState().should((state) => {
      expect(state.queryString).to.eq('shoe');
      expect(state.limit).to.eq(10);
      expect(state.offset).to.eq(20);
      expect(state.tags).to.deep.eq(['new', 'sale']);
      expect(state.includeInactive).to.eq(false);
    });
  });

  it('starts a new search on the first page and keeps the other filters', () => {
    mountWithQuery({ skip: '50', tags: 'new,sale' }, 'boots');
    cy.contains('button', 'Search').click();
    cy.get('@router:push').should((push: any) => {
      const params = new URLSearchParams(push.firstCall.args[0].query);
      expect(params.get('queryString')).to.eq('boots');
      expect(params.get('tags')).to.eq('new,sale');
      expect(params.has('skip')).to.eq(false);
    });
  });

  it('removes the search from the URL when it is cleared', () => {
    mountWithQuery({ queryString: 'boots', tags: 'new' }, '');
    cy.contains('button', 'Search').click();
    cy.get('@router:push').should((push: any) => {
      const params = new URLSearchParams(push.firstCall.args[0].query);
      expect(params.has('queryString')).to.eq(false);
      expect(params.get('tags')).to.eq('new');
    });
  });

  it('keeps reserved characters of a search text', () => {
    ['A&B', '50%', 'a=b', 'C#', 'a+b'].forEach((text) => {
      const params = new URLSearchParams(
        normalizeQuery({}, text, 'queryString') as any,
      );
      expect(params.get('queryString')).to.eq(text);
    });
  });
});
