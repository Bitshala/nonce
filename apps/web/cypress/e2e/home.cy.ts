describe('Home page', () => {
  it('renders the starter heading and increments the counter', () => {
    cy.visit('/');

    cy.getBySel('app-heading').should('have.text', 'Nonce Web');
    cy.getBySel('shared-check').should('contain', 'STUDENT');
    cy.getBySel('counter-button').should('have.text', 'Count is 0').click();
    cy.getBySel('counter-button').should('have.text', 'Count is 1');
  });
});
