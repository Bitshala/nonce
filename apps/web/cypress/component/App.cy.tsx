import App from '../../src/App.tsx';

describe('<App />', () => {
  it('renders and updates the counter', () => {
    cy.mount(<App />);

    cy.getBySel('app-heading').should('have.text', 'Nonce Web');
    cy.getBySel('counter-button').should('have.text', 'Count is 0').click();
    cy.getBySel('counter-button').should('have.text', 'Count is 1');
  });
});
