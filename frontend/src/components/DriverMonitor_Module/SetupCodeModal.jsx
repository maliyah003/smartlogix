import { useState } from 'react';
import { driverAPI } from '../../services/api';

/** Creates the one-time code a driver needs to choose their app password. */
function SetupCodeModal({ driver, isNewDriver, onClose }) {
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const createCode = async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await driverAPI.createSetupCode(driver._id);
            setResult(response.data);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to create a setup code');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="modal-overlay">
            <div className="modal-content" role="dialog" aria-label="App login" style={{ maxWidth: '460px', width: '90%', padding: '2rem' }}>
                <h2 style={{ fontSize: '1.25rem', color: 'var(--text-primary)', margin: '0 0 0.75rem' }}>
                    App login for {driver.name}
                </h2>

                {error && <div className="error-message" style={{ marginBottom: '1rem' }}>{error}</div>}

                {result ? (
                    <>
                        <p style={{ color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                            Give this code to the driver yourself. They enter it in the app to choose a password.
                        </p>
                        <div style={{ margin: '1rem 0', padding: '1rem', textAlign: 'center', fontSize: '1.5rem', fontWeight: 700, letterSpacing: '0.1em', userSelect: 'all', color: 'var(--text-primary)', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)' }}>
                            {result.setupCode}
                        </div>
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                            It works once, until {new Date(result.expiresAt).toLocaleDateString()}. You won’t see it again after closing this.
                        </p>
                    </>
                ) : (
                    <p style={{ color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                        {isNewDriver
                            ? 'This driver needs a one-time setup code before they can sign in to the app.'
                            : 'Create a new setup code? Their current password will stop working, and they will be signed out of the app.'}
                    </p>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                    <button type="button" className="btn btn-secondary" onClick={onClose}>
                        {result ? 'Done' : 'Not now'}
                    </button>
                    {!result && (
                        <button type="button" className="btn-primary" onClick={createCode} disabled={loading}>
                            {loading ? 'Creating…' : 'Create setup code'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

export default SetupCodeModal;
