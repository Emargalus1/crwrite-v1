import React from 'react';
import PropTypes from 'prop-types';
import withStyles from '@material-ui/core/styles/withStyles';
import {ipcRenderer} from '../../../DesktopBridge';
import {Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid} from '@material-ui/core';
import app from 'app';

const styles = theme => ({
    cancel: {
        marginTop: theme.spacing(-1),
        marginBottom: theme.spacing(1),
        backgroundColor: app.button.cancel.backgroundColor,
        color: app.button.cancel.color
    },
    open: {
        marginTop: theme.spacing(-1),
        marginBottom: theme.spacing(1),
        backgroundColor: app.button.save.backgroundColor,
        color: app.button.save.color
    },
    logOutput: {
        width: "calc(100% - 6px)",
    },
});

function ViewLogs(props) {
    const { classes, open, onClose } = props;
    const [logText, setLogText] = React.useState('Loading');

    React.useEffect(() => {
        if (!open) return;
        setLogText('Loading');

        function receivePreview(_event, data) {
            setLogText(data ? data + "\nClick Open/Save to see the full log." : "No logs found.");
        }

        ipcRenderer.once('Logs::Preview', receivePreview);
        ipcRenderer.send('Logs::GetPreview');
        return () => ipcRenderer.removeListener('Logs::Preview', receivePreview);
    }, [open]);

    function handleOpen(event) {
        ipcRenderer.send('Logs::OpenLogFile');
        onClose(event);
    }

    return (
        <Dialog
            open={open}
            aria-labelledby="form-dialog-title"
            maxWidth="sm"
            fullWidth
            PaperProps={{style: {overflow:'hidden'}}}
        >
            <DialogTitle id="form-dialog-title">
                <Grid container>
                    <Grid item xs={1} />
                    <Grid item xs={10}>
                        <center>
                            View Logs
                        </center>
                    </Grid>
                    <Grid item xs={1} />
                </Grid>
            </DialogTitle>
            <DialogContent>
                <br />
                <textarea type="text" disabled={true} overflow="auto" rows="12" cols="78" value={logText} className={classes.logOutput} />
                <br />
            </DialogContent>
            <DialogActions>
                <Grid container spacing={8} justify="center">
                    <Grid item xs={3}>
                        <Button
                            variant="contained"
                            className={classes.cancel}
                            onClick={onClose}
                            fullWidth
                        >
                            CLOSE
                        </Button>
                    </Grid>
                    <Grid item xs={3}>
                        <Button
                            variant="contained"
                            className={classes.open}
                            color="secondary"
                            onClick={handleOpen}
                            fullWidth
                        >
                            OPEN/SAVE
                        </Button>
                    </Grid>
                </Grid>
            </DialogActions>
        </Dialog>
    );
}

ViewLogs.propTypes = {
    classes: PropTypes.object.isRequired,
    open: PropTypes.bool.isRequired,
    onClose: PropTypes.func,
};

export default withStyles(styles)(ViewLogs);